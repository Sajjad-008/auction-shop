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
import { createNotifier } from "../notifications/notifier.js";
import { createNotificationsRepository } from "../notifications/repository.js";
import { createSimulatedGateway } from "./gateway.js";
import { createSettlementsRepository } from "./repository.js";
import { createSettlementsService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the settlement API tests are skipped.",
  );
}

const NOW = new Date("2026-12-20T12:00:00.000Z");
const hours = (value: number) => new Date(NOW.getTime() + value * 3_600_000);
const cheap = { N: 1024, r: 8, p: 1 };

type Agent = ReturnType<typeof request.agent>;
type TestApp = ReturnType<typeof createApp>;

const address = {
  recipientName: "علی رضایی",
  phone: "09123456789",
  postalCode: "1234567890",
  address: "تهران، خیابان آزادی، پلاک ۱۲، واحد ۳",
};

describe.skipIf(!url)("settlement API", () => {
  let db: ReturnType<typeof createDb>;
  let app: TestApp;
  let service: ReturnType<typeof createSettlementsService>;
  let categoryId: number;
  let current = NOW;

  const config = loadConfig({
    CLIENT_ORIGIN: "http://localhost:5173",
    DATABASE_URL: url ?? "postgres://unused",
    LOG_LEVEL: "silent",
  });

  const makeStack = (deadlineHours = 48) => {
    const repo = createSettlementsRepository(db);
    const stackService = createSettlementsService(repo, {
      gateway: createSimulatedGateway(repo),
      notifier: createNotifier(createNotificationsRepository(db)),
      now: () => current,
      deadlineHours,
    });

    const stackApp = createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      settlements: stackService,
      authRateLimit: { windowMs: 60_000, limit: 1000 },
    });

    return { app: stackApp, service: stackService };
  };

  const signUp = async (
    role: "buyer" | "seller",
    name: string,
    email: string,
    target: TestApp = app,
  ) => {
    const agent = request.agent(target);
    const res = await agent
      .post("/api/v1/auth/register")
      .send({ name, email, password: "password-123", role });

    return { agent, id: res.body.user.id as number };
  };

  const signInAdmin = async (): Promise<Agent> => {
    await db
      .insertInto("users")
      .values({
        name: "مدیر سامانه",
        email: "admin@example.com",
        password_hash: await hashPassword("password-123", cheap),
        role: "admin",
      })
      .execute();

    const agent = request.agent(app);

    await agent
      .post("/api/v1/auth/login")
      .send({ email: "admin@example.com", password: "password-123" });

    return agent;
  };

  const seedAuction = async (
    sellerId: number,
    o: {
      title?: string;
      endHours?: number;
      winnerId?: number | null;
      amount?: number;
    } = {},
  ): Promise<number> => {
    const title = o.title ?? "گوشی هوشمند پرچمدار";
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";
    const winner = o.winnerId ?? null;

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
        published_at: hours(-100),
        end_at: hours(o.endHours ?? -1),
        highest_bid: winner ? (o.amount ?? 2_000_000) : null,
        highest_bidder_id: winner,
        bid_count: winner ? 1 : 0,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    return row.id;
  };

  const settlementIdFor = async (agent: Agent): Promise<number> =>
    (await agent.get("/api/v1/me/settlements")).body.items[0].id as number;

  const scenario = async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const winner = await signUp("buyer", "علی رضایی", "ali@example.com");
    const other = await signUp("buyer", "مریم احمدی", "maryam@example.com");

    const auctionId = await seedAuction(seller.id, { winnerId: winner.id });
    const id = await settlementIdFor(winner.agent);

    return { seller, winner, other, auctionId, id };
  };

  const startPayment = (agent: Agent, id: number) =>
    agent.post(`/api/v1/settlements/${id}/pay`);

  const pay = async (
    agent: Agent,
    id: number,
    outcome: "success" | "failure",
  ) => {
    await agent.put(`/api/v1/settlements/${id}/address`).send(address);

    const started = await startPayment(agent, id);
    const ref = started.body.paymentRef as string;

    const result = await agent
      .post(`/api/v1/payments/${ref}/result`)
      .send({ outcome });

    return { ref, result };
  };

  const settlementRow = (id: number) =>
    db
      .selectFrom("settlements")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirstOrThrow();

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
  });

  beforeEach(async () => {
    current = NOW;
    ({ app, service } = makeStack());

    await sql`truncate table payments, settlements, idempotency_keys, bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("creation of settlements", () => {
    it("creates one for an ended auction with a winner, due 48 hours after the end", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const winner = await signUp("buyer", "علی رضایی", "ali@example.com");

      await seedAuction(seller.id, { winnerId: winner.id });

      const res = await winner.agent.get("/api/v1/me/settlements");

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({
        auctionTitle: "گوشی هوشمند پرچمدار",
        amount: 2_000_000,
        status: "awaiting_payment",
        hasAddress: false,
        address: null,
        dueAt: hours(47).toISOString(),
      });
    });

    it("ignores running auctions and ended auctions without bids", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const winner = await signUp("buyer", "علی رضایی", "ali@example.com");

      await seedAuction(seller.id, {
        winnerId: winner.id,
        endHours: 5,
        title: "running",
      });
      await seedAuction(seller.id, { winnerId: null, title: "unsold" });
      await seedAuction(seller.id, { winnerId: winner.id, title: "sold" });

      const res = await winner.agent.get("/api/v1/me/settlements");

      expect(
        res.body.items.map((i: { auctionTitle: string }) => i.auctionTitle),
      ).toEqual(["sold"]);
    });

    it("does not create duplicates when asked repeatedly", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const winner = await signUp("buyer", "علی رضایی", "ali@example.com");

      await seedAuction(seller.id, { winnerId: winner.id });

      await winner.agent.get("/api/v1/me/settlements");
      await winner.agent.get("/api/v1/me/settlements");
      await service.sweep();

      const count = await db
        .selectFrom("settlements")
        .select(sql<number>`count(*)`.as("n"))
        .executeTakeFirstOrThrow();

      expect(Number(count.n)).toBe(1);
    });

    it("tells the winner and the seller that an auction ended with a winner", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const winner = await signUp("buyer", "علی رضایی", "ali@example.com");

      await seedAuction(seller.id, { winnerId: winner.id });

      await winner.agent.get("/api/v1/me/settlements");
      await winner.agent.get("/api/v1/me/settlements");

      const rows = await db
        .selectFrom("notifications")
        .select(["user_id", "type"])
        .orderBy("id")
        .execute();

      expect(rows).toEqual([
        { user_id: winner.id, type: "won" },
        { user_id: seller.id, type: "system" },
      ]);
    });

    it("uses the configured payment deadline", async () => {
      const short = makeStack(24);

      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
        short.app,
      );
      const winner = await signUp(
        "buyer",
        "علی رضایی",
        "ali@example.com",
        short.app,
      );

      await seedAuction(seller.id, { winnerId: winner.id });

      const res = await winner.agent.get("/api/v1/me/settlements");

      expect(res.body.items[0].dueAt).toBe(hours(23).toISOString());
    });
  });

  describe("lists and access", () => {
    it("shows each winner only their own settlements", async () => {
      const { other } = await scenario();

      const res = await other.agent.get("/api/v1/me/settlements");

      expect(res.body.items).toEqual([]);
    });

    it("is for buyers only", async () => {
      const { seller } = await scenario();

      expect((await request(app).get("/api/v1/me/settlements")).status).toBe(
        401,
      );
      expect((await seller.agent.get("/api/v1/me/settlements")).status).toBe(
        403,
      );
    });

    it("lets the winner, the seller and an administrator read a settlement", async () => {
      const { seller, winner, id } = await scenario();
      const admin = await signInAdmin();

      for (const agent of [winner.agent, seller.agent, admin]) {
        expect((await agent.get(`/api/v1/settlements/${id}`)).status).toBe(200);
      }
    });

    it("hides a settlement from everyone else", async () => {
      const { other, id } = await scenario();

      expect((await other.agent.get(`/api/v1/settlements/${id}`)).status).toBe(
        404,
      );
      expect((await request(app).get(`/api/v1/settlements/${id}`)).status).toBe(
        401,
      );
    });

    it("answers 404 for unknown or malformed ids", async () => {
      const { winner } = await scenario();

      expect((await winner.agent.get("/api/v1/settlements/9999")).status).toBe(
        404,
      );

      const bad = await winner.agent.get("/api/v1/settlements/abc");

      expect(bad.status).toBe(404);
      expect(bad.body.code).toBe("SETTLEMENT_NOT_FOUND");
    });

    it("lists the seller's settlements", async () => {
      const { seller } = await scenario();

      const res = await seller.agent.get("/api/v1/seller/settlements");

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
    });
  });

  describe("shipping address", () => {
    it("is saved by the winner and visible to the winner only until payment", async () => {
      const { seller, winner, id } = await scenario();

      const saved = await winner.agent
        .put(`/api/v1/settlements/${id}/address`)
        .send(address);

      expect(saved.status).toBe(200);
      expect(saved.body.settlement.hasAddress).toBe(true);
      expect(saved.body.settlement.address).toMatchObject(address);

      const asSeller = await seller.agent.get(`/api/v1/settlements/${id}`);

      expect(asSeller.body.settlement.address).toBeNull();
      expect(JSON.stringify(asSeller.body)).not.toContain(address.phone);
    });

    it("validates the fields", async () => {
      const { winner, id } = await scenario();

      const res = await winner.agent
        .put(`/api/v1/settlements/${id}/address`)
        .send({ ...address, phone: "123", postalCode: "abc" });

      expect(res.status).toBe(422);
      expect(Object.keys(res.body.fields).sort()).toEqual([
        "phone",
        "postalCode",
      ]);
    });

    it("can be saved only by the winner", async () => {
      const { seller, other, id } = await scenario();

      expect(
        (
          await other.agent
            .put(`/api/v1/settlements/${id}/address`)
            .send(address)
        ).status,
      ).toBe(404);

      expect(
        (
          await seller.agent
            .put(`/api/v1/settlements/${id}/address`)
            .send(address)
        ).status,
      ).toBe(403);
    });

    it("cannot be changed after payment", async () => {
      const { winner, id } = await scenario();

      await pay(winner.agent, id, "success");

      const res = await winner.agent
        .put(`/api/v1/settlements/${id}/address`)
        .send(address);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("INVALID_STATE");
    });
  });

  describe("payment", () => {
    it("needs an address first", async () => {
      const { winner, id } = await scenario();

      const res = await startPayment(winner.agent, id);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("ADDRESS_REQUIRED");
    });

    it("starts a payment that only the payer can read", async () => {
      const { winner, other, id } = await scenario();

      await winner.agent.put(`/api/v1/settlements/${id}/address`).send(address);

      const started = await startPayment(winner.agent, id);

      expect(started.status).toBe(201);
      expect(started.body.paymentUrl).toBe(`/pay/${started.body.paymentRef}`);

      const info = await winner.agent.get(
        `/api/v1/payments/${started.body.paymentRef}`,
      );

      expect(info.status).toBe(200);
      expect(info.body.payment).toMatchObject({
        amount: 2_000_000,
        status: "pending",
        auctionTitle: "گوشی هوشمند پرچمدار",
        settlementId: id,
      });

      expect(
        (await other.agent.get(`/api/v1/payments/${started.body.paymentRef}`))
          .status,
      ).toBe(404);
    });

    it("marks the settlement paid after a verified success and shows the address to the seller", async () => {
      const { seller, winner, id } = await scenario();

      const { result } = await pay(winner.agent, id, "success");

      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({
        status: "succeeded",
        settlementId: id,
      });

      const row = await settlementRow(id);

      expect(row.status).toBe("paid");
      expect(row.paid_at?.toISOString()).toBe(NOW.toISOString());

      const asSeller = await seller.agent.get(`/api/v1/settlements/${id}`);

      expect(asSeller.body.settlement.status).toBe("paid");
      expect(asSeller.body.settlement.address).toMatchObject(address);
    });

    it("keeps the settlement open after a failed payment and allows a new attempt", async () => {
      const { winner, id } = await scenario();

      const failed = await pay(winner.agent, id, "failure");

      expect(failed.result.status).toBe(200);
      expect(failed.result.body.status).toBe("failed");
      expect((await settlementRow(id)).status).toBe("awaiting_payment");

      const retry = await pay(winner.agent, id, "success");

      expect(retry.result.body.status).toBe("succeeded");
      expect((await settlementRow(id)).status).toBe("paid");
    });

    it("treats a repeated success as the same result", async () => {
      const { winner, id } = await scenario();

      const { ref } = await pay(winner.agent, id, "success");

      const again = await winner.agent
        .post(`/api/v1/payments/${ref}/result`)
        .send({ outcome: "success" });

      expect(again.status).toBe(200);
      expect(again.body.status).toBe("succeeded");

      const succeeded = await db
        .selectFrom("payments")
        .select(sql<number>`count(*)`.as("n"))
        .where("status", "=", "succeeded")
        .executeTakeFirstOrThrow();

      expect(Number(succeeded.n)).toBe(1);
    });

    it("refuses to change a closed payment to the opposite result", async () => {
      const { winner, id } = await scenario();

      const { ref } = await pay(winner.agent, id, "success");

      const res = await winner.agent
        .post(`/api/v1/payments/${ref}/result`)
        .send({ outcome: "failure" });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("PAYMENT_CLOSED");
    });

    it("does not start another payment once the settlement is paid", async () => {
      const { winner, id } = await scenario();

      await pay(winner.agent, id, "success");

      const res = await startPayment(winner.agent, id);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("ALREADY_PAID");
    });

    it("refuses to start a payment after the deadline", async () => {
      const { winner, id } = await scenario();

      await winner.agent.put(`/api/v1/settlements/${id}/address`).send(address);

      current = hours(48);

      const res = await startPayment(winner.agent, id);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("DEADLINE_PASSED");
    });

    it("fails a payment that is completed after the deadline", async () => {
      const { winner, id } = await scenario();

      await winner.agent.put(`/api/v1/settlements/${id}/address`).send(address);

      const started = await startPayment(winner.agent, id);

      current = hours(48);

      const res = await winner.agent
        .post(`/api/v1/payments/${started.body.paymentRef}/result`)
        .send({ outcome: "success" });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("DEADLINE_PASSED");
      expect((await settlementRow(id)).status).not.toBe("paid");

      const payment = await db
        .selectFrom("payments")
        .select("status")
        .executeTakeFirstOrThrow();

      expect(payment.status).toBe("failed");
    });

    it("is for the winner only", async () => {
      const { seller, other, id } = await scenario();

      expect((await startPayment(other.agent, id)).status).toBe(404);
      expect((await startPayment(seller.agent, id)).status).toBe(403);
      expect((await request(app).get("/api/v1/payments/abc")).status).toBe(401);
    });
  });

  describe("shipping and confirmation", () => {
    it("does not let the seller ship before payment", async () => {
      const { seller, id } = await scenario();

      const res = await seller.agent.post(`/api/v1/settlements/${id}/ship`);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("INVALID_STATE");
    });

    it("lets the seller ship after payment and the winner confirm receipt", async () => {
      const { seller, winner, id } = await scenario();

      await pay(winner.agent, id, "success");

      const shipped = await seller.agent.post(`/api/v1/settlements/${id}/ship`);

      expect(shipped.status).toBe(200);
      expect(shipped.body.settlement.status).toBe("shipped");

      const done = await winner.agent.post(`/api/v1/settlements/${id}/confirm`);

      expect(done.status).toBe(200);
      expect(done.body.settlement.status).toBe("completed");
      expect((await settlementRow(id)).completed_at).not.toBeNull();
    });

    it("does not let the winner confirm before the item is shipped", async () => {
      const { winner, id } = await scenario();

      await pay(winner.agent, id, "success");

      const res = await winner.agent.post(`/api/v1/settlements/${id}/confirm`);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("INVALID_STATE");
    });

    it("keeps shipping to the owner seller and confirmation to the winner", async () => {
      const { seller, winner, other, id } = await scenario();

      await pay(winner.agent, id, "success");

      const stranger = await signUp(
        "seller",
        "فروشنده دیگر",
        "other-seller@example.com",
      );

      expect(
        (await stranger.agent.post(`/api/v1/settlements/${id}/ship`)).status,
      ).toBe(404);

      expect(
        (await winner.agent.post(`/api/v1/settlements/${id}/ship`)).status,
      ).toBe(403);

      await seller.agent.post(`/api/v1/settlements/${id}/ship`);

      expect(
        (await other.agent.post(`/api/v1/settlements/${id}/confirm`)).status,
      ).toBe(404);

      expect(
        (await seller.agent.post(`/api/v1/settlements/${id}/confirm`)).status,
      ).toBe(403);
    });
  });

  describe("sweep", () => {
    it("marks overdue unpaid settlements as defaulted and does it only once", async () => {
      const { seller, winner, id } = await scenario();

      current = hours(60);

      expect(await service.sweep()).toMatchObject({
        created: 0,
        defaulted: 1,
      });
      expect(await service.sweep()).toMatchObject({
        created: 0,
        defaulted: 0,
      });

      const res = await winner.agent.get(`/api/v1/settlements/${id}`);

      expect(res.body.settlement.status).toBe("defaulted");
      expect(
        (await seller.agent.get(`/api/v1/settlements/${id}`)).body.settlement
          .status,
      ).toBe("defaulted");
    });

    it("does not touch paid settlements", async () => {
      const { winner, id } = await scenario();

      await pay(winner.agent, id, "success");

      current = hours(60);

      expect((await service.sweep()).defaulted).toBe(0);
      expect((await settlementRow(id)).status).toBe("paid");
    });

    it("creates settlements for auctions that ended since the last run", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const winner = await signUp("buyer", "علی رضایی", "ali@example.com");

      await seedAuction(seller.id, { winnerId: winner.id, endHours: 5 });

      expect((await service.sweep()).created).toBe(0);

      current = hours(6);

      expect((await service.sweep()).created).toBe(1);
    });

    it("blocks address and payment once defaulted", async () => {
      const { winner, id } = await scenario();

      current = hours(60);
      await service.sweep();

      const saved = await winner.agent
        .put(`/api/v1/settlements/${id}/address`)
        .send(address);

      expect(saved.status).toBe(409);
      expect(saved.body.code).toBe("DEADLINE_PASSED");
      expect((await startPayment(winner.agent, id)).body.code).toBe(
        "DEADLINE_PASSED",
      );
    });
  });
});
