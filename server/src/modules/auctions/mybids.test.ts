import request from "supertest";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { loadConfig } from "../../config.js";
import { createDb, pingDb } from "../../db/connection.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import { createLogger } from "../../logger.js";
import { createIdentityRepository } from "../identity/repository.js";
import { createIdentityService } from "../identity/service.js";
import { createRuleBasedModerator } from "../moderation/moderator.js";
import { normalizeText } from "../moderation/normalize.js";
import { createAuctionsRepository } from "./repository.js";
import { createAuctionsService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    'TEST_DATABASE_URL is not set: the "my bids" API tests are skipped.',
  );
}

const NOW = new Date("2026-12-14T12:00:00.000Z");
const minutes = (value: number) => new Date(NOW.getTime() + value * 60_000);
const cheap = { N: 1024, r: 8, p: 1 };

describe.skipIf(!url)("my bids and the viewer status", () => {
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

  const seedAuction = async (
    sellerId: number,
    title: string,
    endInMinutes: number,
    highest: number,
    highestBidderId: number,
    bidCount: number,
  ): Promise<number> => {
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";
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
        status: "running",
        published_at: minutes(-120),
        end_at: minutes(endInMinutes),
        highest_bid: highest,
        highest_bidder_id: highestBidderId,
        bid_count: bidCount,
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    return row.id;
  };

  const addBid = (
    auctionId: number,
    userId: number,
    amount: number,
    minutesAgo: number,
  ) =>
    db
      .insertInto("bids")
      .values({
        auction_id: auctionId,
        user_id: userId,
        amount,
        created_at: minutes(-minutesAgo),
      })
      .execute();

  const scenario = async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const me = await signUp("buyer", "علی رضایی", "me@example.com");
    const other = await signUp("buyer", "مریم احمدی", "other@example.com");

    const leading = await seedAuction(
      seller.id,
      "running-leading",
      60,
      2_000_000,
      me.id,
      2,
    );
    await addBid(leading, me.id, 1_900_000, 20);
    await addBid(leading, me.id, 2_000_000, 10);

    const outbid = await seedAuction(
      seller.id,
      "running-outbid",
      60,
      3_000_000,
      other.id,
      2,
    );
    await addBid(outbid, me.id, 2_900_000, 20);
    await addBid(outbid, other.id, 3_000_000, 10);

    const won = await seedAuction(
      seller.id,
      "ended-won",
      -10,
      5_000_000,
      me.id,
      1,
    );
    await addBid(won, me.id, 5_000_000, 30);

    const lost = await seedAuction(
      seller.id,
      "ended-lost",
      -10,
      6_000_000,
      other.id,
      2,
    );
    await addBid(lost, me.id, 5_500_000, 40);
    await addBid(lost, other.id, 6_000_000, 30);

    const untouched = await seedAuction(
      seller.id,
      "untouched",
      60,
      1_500_000,
      other.id,
      1,
    );
    await addBid(untouched, other.id, 1_500_000, 5);

    return {
      seller,
      me,
      other,
      ids: { leading, outbid, won, lost, untouched },
    };
  };

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
    const category = await db
      .selectFrom("categories")
      .select("id")
      .where("slug", "=", "electronics")
      .executeTakeFirstOrThrow();
    categoryId = category.id;
    app = createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      auctions: createAuctionsService(createAuctionsRepository(db), {
        moderator: createRuleBasedModerator(),
        now: () => NOW,
      }),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
    });
  });

  beforeEach(async () => {
    await sql`truncate table idempotency_keys, bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("GET /me/bids", () => {
    it("lists only the auctions I bid on, with my best bid and status", async () => {
      const { me } = await scenario();
      const res = await me.agent.get("/api/v1/me/bids");
      expect(res.status).toBe(200);

      const byTitle = Object.fromEntries(
        res.body.items.map((item: { title: string }) => [item.title, item]),
      );
      expect(Object.keys(byTitle).sort()).toEqual([
        "ended-lost",
        "ended-won",
        "running-leading",
        "running-outbid",
      ]);
      expect(byTitle["running-leading"]).toMatchObject({
        status: "leading",
        myBestBid: 2_000_000,
        currentPrice: 2_000_000,
      });
      expect(byTitle["running-outbid"]).toMatchObject({
        status: "outbid",
        myBestBid: 2_900_000,
        currentPrice: 3_000_000,
      });
      expect(byTitle["ended-won"]).toMatchObject({
        status: "won",
        myBestBid: 5_000_000,
      });
      expect(byTitle["ended-lost"]).toMatchObject({
        status: "lost",
        myBestBid: 5_500_000,
      });
    });

    it("puts the newest auction first", async () => {
      const { me } = await scenario();
      const res = await me.agent.get("/api/v1/me/bids");
      const ids: number[] = res.body.items.map(
        (item: { id: number }) => item.id,
      );
      expect(ids).toEqual([...ids].sort((a, b) => b - a));
    });

    it("is empty for a buyer without bids", async () => {
      await scenario();
      const fresh = await signUp("buyer", "خریدار تازه", "fresh@example.com");
      const res = await fresh.agent.get("/api/v1/me/bids");
      expect(res.body.items).toEqual([]);
    });

    it("is for buyers only", async () => {
      const { seller } = await scenario();
      expect((await request(app).get("/api/v1/me/bids")).status).toBe(401);
      expect((await seller.agent.get("/api/v1/me/bids")).status).toBe(403);
    });
  });

  describe("myStatus in the auction detail", () => {
    it("tells each viewer where they stand", async () => {
      const { me, ids } = await scenario();
      const status = async (
        agent: ReturnType<typeof request.agent>,
        id: number,
      ) => (await agent.get(`/api/v1/auctions/${id}`)).body.auction.myStatus;

      expect(await status(me.agent, ids.leading)).toBe("leading");
      expect(await status(me.agent, ids.outbid)).toBe("outbid");
      expect(await status(me.agent, ids.won)).toBe("won");
      expect(await status(me.agent, ids.lost)).toBe("lost");
      expect(await status(me.agent, ids.untouched)).toBeNull();
    });

    it("is null for guests", async () => {
      const { ids } = await scenario();
      const res = await request(app).get(`/api/v1/auctions/${ids.leading}`);
      expect(res.body.auction.myStatus).toBeNull();
    });
  });
});
