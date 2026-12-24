import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import type { Insertable } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { loadConfig } from "../../config.js";
import { createDb, pingDb } from "../../db/connection.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import type { AuctionsTable } from "../../db/types.js";
import { createLogger } from "../../logger.js";
import { createAuctionsRepository } from "../auctions/repository.js";
import { createAuctionsService } from "../auctions/service.js";
import { hashPassword } from "../identity/password.js";
import { createIdentityRepository } from "../identity/repository.js";
import { createIdentityService } from "../identity/service.js";
import { createRuleBasedModerator } from "../moderation/moderator.js";
import { normalizeText } from "../moderation/normalize.js";
import { createBiddingRepository } from "./repository.js";
import { createBiddingService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the bidding API tests are skipped.",
  );
}

const NOW = new Date("2026-12-12T12:00:00.000Z");
const minutes = (value: number) => new Date(NOW.getTime() + value * 60_000);
const cheap = { N: 1024, r: 8, p: 1 };

type Agent = ReturnType<typeof request.agent>;
type TestApp = ReturnType<typeof createApp>;

interface Seed {
  startPrice?: number;
  step?: number;
  status?: "running" | "pending_review";
  endInMinutes?: number;
  highest?: number;
  highestBidderId?: number;
  bids?: number;
}

describe.skipIf(!url)("bidding API", () => {
  let db: ReturnType<typeof createDb>;
  let app: TestApp;
  let categoryId: number;

  const config = loadConfig({
    CLIENT_ORIGIN: "http://localhost:5173",
    DATABASE_URL: url ?? "postgres://unused",
    LOG_LEVEL: "silent",
  });

  const makeApp = (bidLimits = { windowMs: 60_000, limit: 1000 }): TestApp =>
    createApp({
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
      bidding: createBiddingService(createBiddingRepository(db), {
        now: () => NOW,
      }),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
      bidRateLimit: bidLimits,
    });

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

  const seed = async (sellerId: number, s: Seed = {}): Promise<number> => {
    const title = "گوشی هوشمند پرچمدار";
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";
    const status = s.status ?? "running";
    const values: Insertable<AuctionsTable> = {
      seller_id: sellerId,
      category_id: categoryId,
      title,
      description,
      search_text: normalizeText(`${title} ${description}`),
      start_price: s.startPrice ?? 1_000_000,
      bid_step: s.step ?? 100_000,
      duration_minutes: 60,
      status,
      published_at: status === "running" ? minutes(-60) : null,
      end_at: status === "running" ? minutes(s.endInMinutes ?? 60) : null,
      highest_bid: s.highest ?? null,
      highest_bidder_id: s.highestBidderId ?? null,
      bid_count: s.bids ?? 0,
    };
    const row = await db
      .insertInto("auctions")
      .values(values)
      .returning("id")
      .executeTakeFirstOrThrow();
    return row.id;
  };

  const bid = (
    agent: Agent,
    auctionId: number | string,
    amount: unknown,
    key: string = randomUUID(),
  ) =>
    agent
      .post(`/api/v1/auctions/${auctionId}/bids`)
      .set("Idempotency-Key", key)
      .send({ amount });

  const bidRows = () =>
    db
      .selectFrom("bids")
      .select(["id", "user_id", "amount"])
      .orderBy("id")
      .execute();

  const auctionState = (id: number) =>
    db
      .selectFrom("auctions")
      .select(["highest_bid", "highest_bidder_id", "bid_count"])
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
    app = makeApp();
  });

  beforeEach(async () => {
    await sql`truncate table idempotency_keys, bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("placing a bid", () => {
    it("accepts the first bid at the start price", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);

      const res = await bid(buyer.agent, id, 1_000_000);
      expect(res.status).toBe(201);
      expect(res.body.bid.amount).toBe(1_000_000);
      expect(res.body.auction).toMatchObject({
        id,
        currentPrice: 1_000_000,
        minNextBid: 1_100_000,
        bidCount: 1,
      });

      expect(await auctionState(id)).toEqual({
        highest_bid: 1_000_000,
        highest_bidder_id: buyer.id,
        bid_count: 1,
      });
      expect(await bidRows()).toHaveLength(1);
    });

    it("rejects a first bid below the start price and tells the minimum", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);

      const res = await bid(buyer.agent, id, 999_999);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("BID_TOO_LOW");
      expect(res.body.details.minNextBid).toBe(1_000_000);
      expect(await bidRows()).toHaveLength(0);
      expect((await auctionState(id)).bid_count).toBe(0);
    });

    it("requires the previous bid plus the step", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const rival = await signUp("buyer", "مریم احمدی", "maryam@example.com");
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id, {
        highest: 2_000_000,
        highestBidderId: rival.id,
        bids: 1,
      });

      const low = await bid(buyer.agent, id, 2_050_000);
      expect(low.status).toBe(409);
      expect(low.body.details.minNextBid).toBe(2_100_000);

      expect((await bid(buyer.agent, id, 2_100_000)).status).toBe(201);
    });

    it("refuses the current highest bidder", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);

      expect((await bid(buyer.agent, id, 1_000_000)).status).toBe(201);
      const again = await bid(buyer.agent, id, 1_500_000);
      expect(again.status).toBe(409);
      expect(again.body.code).toBe("ALREADY_HIGHEST");
    });

    it("lets another buyer outbid and keeps the earlier bid", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const first = await signUp("buyer", "علی رضایی", "ali@example.com");
      const second = await signUp("buyer", "مریم احمدی", "maryam@example.com");
      const id = await seed(seller.id);

      await bid(first.agent, id, 1_000_000);
      const res = await bid(second.agent, id, 1_100_000);
      expect(res.status).toBe(201);
      expect(res.body.auction.minNextBid).toBe(1_200_000);

      expect((await auctionState(id)).highest_bidder_id).toBe(second.id);
      expect(await bidRows()).toHaveLength(2);
    });

    it("rejects bids on an ended auction, including exactly at the end time", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const past = await seed(seller.id, { endInMinutes: -5 });
      const boundary = await seed(seller.id, { endInMinutes: 0 });

      for (const id of [past, boundary]) {
        const res = await bid(buyer.agent, id, 1_000_000);
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("AUCTION_ENDED");
      }
      expect(await bidRows()).toHaveLength(0);
    });

    it("treats unpublished, unknown and malformed ids as not found", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const pending = await seed(seller.id, { status: "pending_review" });

      for (const id of [pending, 9999, "abc"]) {
        const res = await bid(buyer.agent, id, 1_000_000);
        expect(res.status).toBe(404);
        expect(res.body.code).toBe("AUCTION_NOT_FOUND");
      }
    });

    it("is only for logged-in buyers", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id);

      const guest = await bid(request.agent(app), id, 1_000_000);
      expect(guest.status).toBe(401);

      const asSeller = await bid(seller.agent, id, 1_000_000);
      expect(asSeller.status).toBe(403);
      expect(asSeller.body.code).toBe("FORBIDDEN");

      const admin = await signInAdmin();
      const asAdmin = await bid(admin, id, 1_000_000);
      expect(asAdmin.status).toBe(403);
      expect(asAdmin.body.code).toBe("FORBIDDEN");

      expect(await bidRows()).toHaveLength(0);
    });

    it("validates the amount", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);

      for (const amount of ["abc", 1.5, -5, 0, 10 ** 13, undefined]) {
        const res = await bid(buyer.agent, id, amount);
        expect(res.status).toBe(422);
        expect(res.body.fields).toHaveProperty("amount");
      }
    });

    it("requires a valid idempotency key", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);

      const missing = await buyer.agent
        .post(`/api/v1/auctions/${id}/bids`)
        .send({ amount: 1_000_000 });
      expect(missing.status).toBe(400);
      expect(missing.body.code).toBe("IDEMPOTENCY_KEY_INVALID");

      const short = await bid(buyer.agent, id, 1_000_000, "short");
      expect(short.status).toBe(400);
      expect(await bidRows()).toHaveLength(0);
    });

    it("appears in the auction detail with the bidder masked", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);
      await bid(buyer.agent, id, 1_000_000);

      const guest = await request(app).get(`/api/v1/auctions/${id}`);
      expect(guest.body.auction.currentPrice).toBe(1_000_000);
      expect(guest.body.auction.minNextBid).toBe(1_100_000);
      expect(guest.body.auction.bids[0]).toMatchObject({
        user: "ع***ی",
        amount: 1_000_000,
        mine: false,
      });

      const mine = await buyer.agent.get(`/api/v1/auctions/${id}`);
      expect(mine.body.auction.bids[0].mine).toBe(true);
    });

    it("limits bursts of bids per user", async () => {
      const limited = makeApp({ windowMs: 60_000, limit: 2 });
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp(
        "buyer",
        "علی رضایی",
        "ali@example.com",
        limited,
      );
      const id = await seed(seller.id);

      await bid(buyer.agent, id, 1_000_000);
      await bid(buyer.agent, id, 1_100_000);
      const blocked = await bid(buyer.agent, id, 1_200_000);
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe("TOO_MANY_REQUESTS");
    });
  });

  describe("idempotency", () => {
    it("replays a repeated request without a second bid", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);
      const key = randomUUID();

      const first = await bid(buyer.agent, id, 1_000_000, key);
      const second = await bid(buyer.agent, id, 1_000_000, key);
      expect(first.status).toBe(201);
      expect(second.status).toBe(200);
      expect(second.headers["idempotent-replay"]).toBe("true");
      expect(second.body.bid.id).toBe(first.body.bid.id);
      expect(await bidRows()).toHaveLength(1);
      expect((await auctionState(id)).bid_count).toBe(1);
    });

    it("refuses to reuse a key for a different request", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);
      const key = randomUUID();

      await bid(buyer.agent, id, 1_000_000, key);
      const reused = await bid(buyer.agent, id, 1_200_000, key);
      expect(reused.status).toBe(422);
      expect(reused.body.code).toBe("IDEMPOTENCY_KEY_REUSED");
      expect(await bidRows()).toHaveLength(1);
    });

    it("does not remember a rejected bid under its key", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);
      const key = randomUUID();

      expect((await bid(buyer.agent, id, 500_000, key)).status).toBe(409);
      expect((await bid(buyer.agent, id, 1_000_000, key)).status).toBe(201);
    });
  });

  describe("concurrency", () => {
    it("accepts exactly one of many simultaneous bids with the same amount", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id);
      const buyers = [];
      for (let i = 0; i < 10; i += 1) {
        buyers.push(
          await signUp(
            "buyer",
            `خریدار ${i + 1} نمونه`,
            `buyer${i}@example.com`,
          ),
        );
      }

      const results = await Promise.all(
        buyers.map((b) => bid(b.agent, id, 1_000_000)),
      );

      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      const rejected = results.filter((r) => r.status !== 201);
      expect(rejected).toHaveLength(9);
      for (const r of rejected) {
        expect(r.status).toBe(409);
        expect(r.body.code).toBe("BID_TOO_LOW");
        expect(r.body.details.minNextBid).toBe(1_100_000);
      }

      expect(await bidRows()).toHaveLength(1);
      expect((await auctionState(id)).bid_count).toBe(1);
    });

    it("keeps the history strictly increasing under simultaneous bids of different amounts", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id);
      const buyers = [];
      for (let i = 0; i < 8; i += 1) {
        buyers.push(
          await signUp(
            "buyer",
            `خریدار ${i + 1} نمونه`,
            `buyer${i}@example.com`,
          ),
        );
      }

      const results = await Promise.all(
        buyers.map((b, k) => bid(b.agent, id, 1_000_000 + k * 100_000)),
      );

      const accepted = results.filter((r) => r.status === 201);
      expect(accepted.length).toBeGreaterThan(0);
      for (const r of results.filter((x) => x.status !== 201)) {
        expect(r.status).toBe(409);
        expect(r.body.code).toBe("BID_TOO_LOW");
      }

      const rows = await bidRows();
      expect(rows).toHaveLength(accepted.length);
      rows.forEach((row, index) => {
        const minimum =
          index === 0 ? 1_000_000 : rows[index - 1].amount + 100_000;
        expect(row.amount).toBeGreaterThanOrEqual(minimum);
      });

      const last = rows[rows.length - 1];
      expect(await auctionState(id)).toEqual({
        highest_bid: last.amount,
        highest_bidder_id: last.user_id,
        bid_count: rows.length,
      });
    });

    it("creates one bid for two simultaneous requests with the same key", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seed(seller.id);
      const key = randomUUID();

      const [a, b] = await Promise.all([
        bid(buyer.agent, id, 1_000_000, key),
        bid(buyer.agent, id, 1_000_000, key),
      ]);

      expect([a.status, b.status].sort()).toEqual([200, 201]);
      expect(a.body.bid.id).toBe(b.body.bid.id);
      expect(await bidRows()).toHaveLength(1);
    });
  });
});
