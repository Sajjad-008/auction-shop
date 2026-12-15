import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { loadConfig } from "../../config.js";
import { createDb, pingDb } from "../../db/connection.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import { createLogger } from "../../logger.js";
import { hashPassword } from "../identity/password.js";
import { createIdentityRepository } from "../identity/repository.js";
import { createIdentityService } from "../identity/service.js";
import { normalizeText } from "../moderation/normalize.js";
import { createFavoritesRepository } from "./repository.js";
import { createFavoritesService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the favorites tests are skipped.",
  );
}

const NOW = new Date("2026-12-20T12:00:00.000Z");
const cheap = { N: 1024, r: 8, p: 1 };

describe.skipIf(!url)("favorites API", () => {
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createApp>;
  let categoryId: number;

  const config = loadConfig({
    CLIENT_ORIGIN: "http://localhost:5173",
    DATABASE_URL: url ?? "postgres://unused",
    LOG_LEVEL: "silent",
  });

  const signUp = async (
    role: "buyer" | "seller",
    name: string,
    email: string,
  ) => {
    const agent = request.agent(app);
    const res = await agent
      .post("/api/v1/auth/register")
      .send({ name, email, password: "password-123", role });
    return { agent, id: res.body.user.id as number };
  };

  const seed = async (
    sellerId: number,
    title: string,
    o: { status?: "running" | "pending_review"; hidden?: boolean } = {},
  ): Promise<number> => {
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";
    const status = o.status ?? "running";
    const row = await db
      .insertInto("auctions")
      .values({
        seller_id: sellerId,
        category_id: categoryId,
        title,
        description,
        search_text: normalizeText(`${title} ${description}`),
        start_price: 1_000_000,
        bid_step: 100_000,
        duration_minutes: 60,
        status,
        published_at: status === "running" ? NOW : null,
        end_at:
          status === "running" ? new Date(NOW.getTime() + 3_600_000) : null,
        hidden_at: o.hidden ? NOW : null,
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    return row.id;
  };

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
    categoryId = (
      await db
        .selectFrom("categories")
        .select("id")
        .where("slug", "=", "watches")
        .executeTakeFirstOrThrow()
    ).id;
    app = createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      favorites: createFavoritesService(createFavoritesRepository(db)),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
    });
  });

  beforeEach(async () => {
    await sql`truncate table penalties, payments, settlements, idempotency_keys, bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  it("adds favorites and lists them as summaries, newest first", async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
    const first = await seed(seller.id, "کالای اول");
    const second = await seed(seller.id, "کالای دوم");

    expect((await ali.agent.put(`/api/v1/me/favorites/${first}`)).status).toBe(
      204,
    );
    expect((await ali.agent.put(`/api/v1/me/favorites/${second}`)).status).toBe(
      204,
    );

    const res = await ali.agent.get("/api/v1/me/favorites");
    expect(res.status).toBe(200);
    expect(res.body.items.map((i: { title: string }) => i.title)).toEqual([
      "کالای دوم",
      "کالای اول",
    ]);
    expect(res.body.items[0]).toMatchObject({
      id: second,
      currentPrice: 1_000_000,
      category: "watches",
    });
  });

  it("adds and removes idempotently", async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
    const id = await seed(seller.id, "کالای اول");

    await ali.agent.put(`/api/v1/me/favorites/${id}`);
    expect((await ali.agent.put(`/api/v1/me/favorites/${id}`)).status).toBe(
      204,
    );
    expect(
      (await ali.agent.get("/api/v1/me/favorites")).body.items,
    ).toHaveLength(1);

    expect((await ali.agent.delete(`/api/v1/me/favorites/${id}`)).status).toBe(
      204,
    );
    expect((await ali.agent.delete(`/api/v1/me/favorites/${id}`)).status).toBe(
      204,
    );
    expect((await ali.agent.get("/api/v1/me/favorites")).body.items).toEqual(
      [],
    );
  });

  it("refuses unknown, unpublished and hidden auctions", async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
    const pending = await seed(seller.id, "در انتظار", {
      status: "pending_review",
    });
    const hidden = await seed(seller.id, "پنهان", { hidden: true });

    for (const id of [9999, pending, hidden]) {
      const res = await ali.agent.put(`/api/v1/me/favorites/${id}`);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("AUCTION_NOT_FOUND");
    }
    expect((await ali.agent.put("/api/v1/me/favorites/abc")).status).toBe(404);
  });

  it("stops listing an auction that became hidden", async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
    const id = await seed(seller.id, "کالای اول");
    await ali.agent.put(`/api/v1/me/favorites/${id}`);

    await db
      .updateTable("auctions")
      .set({ hidden_at: NOW })
      .where("id", "=", id)
      .execute();
    expect((await ali.agent.get("/api/v1/me/favorites")).body.items).toEqual(
      [],
    );
  });

  it("keeps every user's favorites separate", async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
    const maryam = await signUp("buyer", "مریم احمدی", "maryam@example.com");
    const id = await seed(seller.id, "کالای اول");

    await ali.agent.put(`/api/v1/me/favorites/${id}`);
    expect((await maryam.agent.get("/api/v1/me/favorites")).body.items).toEqual(
      [],
    );
  });

  it("is for buyers and sellers only", async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const id = await seed(seller.id, "کالای اول");
    await db
      .insertInto("users")
      .values({
        name: "مدیر",
        email: "admin@example.com",
        password_hash: await hashPassword("password-123", cheap),
        role: "admin",
      })
      .execute();
    const admin = request.agent(app);
    await admin
      .post("/api/v1/auth/login")
      .send({ email: "admin@example.com", password: "password-123" });

    expect((await seller.agent.put(`/api/v1/me/favorites/${id}`)).status).toBe(
      204,
    );
    expect((await admin.put(`/api/v1/me/favorites/${id}`)).status).toBe(403);
    expect((await request(app).get("/api/v1/me/favorites")).status).toBe(401);
  });
});
