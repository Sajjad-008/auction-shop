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
import { createBiddingRepository } from "../bidding/repository.js";
import { createBiddingService } from "../bidding/service.js";
import { hashPassword } from "../identity/password.js";
import { createIdentityRepository } from "../identity/repository.js";
import { createIdentityService } from "../identity/service.js";
import { createRuleBasedModerator } from "../moderation/moderator.js";
import { normalizeText } from "../moderation/normalize.js";
import { createNotifier } from "../notifications/notifier.js";
import { createNotificationsRepository } from "../notifications/repository.js";
import { createSimulatedGateway } from "../settlements/gateway.js";
import { createSettlementsRepository } from "../settlements/repository.js";
import { createSettlementsService } from "../settlements/service.js";
import { createPenaltiesRepository } from "./repository.js";
import { createPenaltiesService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn("TEST_DATABASE_URL is not set: the penalty tests are skipped.");
}

const NOW = new Date("2026-12-22T12:00:00.000Z");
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

interface SeedOptions {
  title?: string;
  endHours?: number;
  round?: number;
  bids?: { userId: number; amount: number }[];
}

describe.skipIf(!url)("penalties, re-opening and retention", () => {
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

  const makeStack = () => {
    const settlementsRepo = createSettlementsRepository(db);
    const gateway = createSimulatedGateway(settlementsRepo);

    const settlements = createSettlementsService(settlementsRepo, {
      gateway,
      notifier: createNotifier(createNotificationsRepository(db)),
      now: () => current,
      deadlineHours: 48,
      policy: {
        fineMin: 100_000,
        fineMax: 10_000_000,
        reopenMinutes: 1440,
        maxReopens: 2,
        retentionHours: 72,
      },
    });

    const stackApp = createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      auctions: createAuctionsService(createAuctionsRepository(db), {
        moderator: createRuleBasedModerator(),
        now: () => current,
      }),
      bidding: createBiddingService(createBiddingRepository(db), {
        now: () => current,
      }),
      settlements,
      penalties: createPenaltiesService(createPenaltiesRepository(db), {
        gateway,
        now: () => current,
      }),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
      bidRateLimit: { windowMs: 60_000, limit: 1000 },
    });

    return { app: stackApp, service: settlements };
  };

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

  const seed = async (
    sellerId: number,
    o: SeedOptions = {},
  ): Promise<number> => {
    const title = o.title ?? "گوشی هوشمند پرچمدار";
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";
    const bids = o.bids ?? [];

    let top: { userId: number; amount: number } | undefined;

    for (const b of bids) {
      if (!top || b.amount > top.amount) top = b;
    }

    const values: Insertable<AuctionsTable> = {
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
      highest_bid: top?.amount ?? null,
      highest_bidder_id: top?.userId ?? null,
      bid_count: bids.length,
      round: o.round ?? 1,
    };

    const row = await db
      .insertInto("auctions")
      .values(values)
      .returning("id")
      .executeTakeFirstOrThrow();

    for (const [index, b] of bids.entries()) {
      await db
        .insertInto("bids")
        .values({
          auction_id: row.id,
          user_id: b.userId,
          amount: b.amount,
          created_at: hours(-10 + index),
        })
        .execute();
    }

    return row.id;
  };

  const bid = (agent: Agent, auctionId: number, amount: number) =>
    agent
      .post(`/api/v1/auctions/${auctionId}/bids`)
      .set("Idempotency-Key", randomUUID())
      .send({ amount });

  const payFine = async (
    agent: Agent,
    outcome: "success" | "failure" = "success",
  ) => {
    const list = await agent.get("/api/v1/me/penalties");
    const id = list.body.items[0].id as number;
    const started = await agent.post(`/api/v1/penalties/${id}/pay`);
    const ref = started.body.paymentRef as string;

    const result = await agent
      .post(`/api/v1/payments/${ref}/result`)
      .send({ outcome });

    return { id, ref, started, result };
  };

  const settlementIdOf = async (agent: Agent): Promise<number> =>
    (await agent.get("/api/v1/me/settlements")).body.items[0].id as number;

  const payOrder = async (agent: Agent, id: number) => {
    await agent.put(`/api/v1/settlements/${id}/address`).send(address);

    const started = await agent.post(`/api/v1/settlements/${id}/pay`);

    await agent
      .post(`/api/v1/payments/${started.body.paymentRef}/result`)
      .send({ outcome: "success" });
  };

  // برنده‌ی علی (۲ میلیون) با نفر دوم مریم (۱٫۵ میلیون)؛ مزایده یک ساعت پیش تمام شده است
  const scenario = async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
    const maryam = await signUp("buyer", "مریم احمدی", "maryam@example.com");

    const auctionId = await seed(seller.id, {
      bids: [
        { userId: maryam.id, amount: 1_500_000 },
        { userId: ali.id, amount: 2_000_000 },
      ],
    });

    return { seller, ali, maryam, auctionId };
  };

  const threeDefaults = async () => {
    const seller = await signUp(
      "seller",
      "فروشنده نمونه",
      "seller@example.com",
    );
    const ali = await signUp("buyer", "علی رضایی", "ali@example.com");

    for (const title of ["کالای اول", "کالای دوم", "کالای سوم"]) {
      await seed(seller.id, {
        title,
        bids: [{ userId: ali.id, amount: 2_000_000 }],
      });
    }

    current = hours(60);
    await service.sweep();

    return { seller, ali };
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
  });

  beforeEach(async () => {
    current = NOW;
    ({ app, service } = makeStack());

    await sql`truncate table penalties, payments, settlements, idempotency_keys, bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("a missed payment deadline", () => {
    it("fines the winner 10% of the winning amount and records it", async () => {
      const { ali } = await scenario();

      current = hours(60);

      expect(await service.sweep()).toMatchObject({
        created: 1,
        defaulted: 1,
        reopened: 1,
      });

      const res = await ali.agent.get("/api/v1/me/penalties");

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({
        amount: 200_000,
        ratePercent: 10,
        status: "unpaid",
        auctionTitle: "گوشی هوشمند پرچمدار",
      });
    });

    it("tells the winner about the fine and the seller about the missed payment", async () => {
      const { seller, ali } = await scenario();

      current = hours(60);
      await service.sweep();

      const rows = await db
        .selectFrom("notifications")
        .select(["user_id", "type", "link"])
        .where("link", "in", ["/penalties", "/seller/auctions"])
        .execute();

      expect(rows).toEqual(
        expect.arrayContaining([
          { user_id: ali.id, type: "system", link: "/penalties" },
          { user_id: seller.id, type: "system", link: "/seller/auctions" },
        ]),
      );
    });

    it("voids the winner's bids, falls back to the next bid and re-opens for 24 hours", async () => {
      const { auctionId } = await scenario();

      current = hours(60);
      await service.sweep();

      const detail = await request(app).get(`/api/v1/auctions/${auctionId}`);

      expect(detail.status).toBe(200);
      expect(detail.body.auction).toMatchObject({
        status: "running",
        round: 2,
        currentPrice: 1_500_000,
        bidCount: 1,
        minNextBid: 1_600_000,
        endAt: hours(84).toISOString(),
      });
      expect(detail.body.auction.bids).toHaveLength(1);

      const voided = await db
        .selectFrom("bids")
        .select("status")
        .where("amount", "=", 2_000_000)
        .executeTakeFirstOrThrow();

      expect(voided.status).toBe("void");
    });

    it("bars the defaulter from the re-opened auction but lets others bid", async () => {
      const { ali, auctionId } = await scenario();
      const third = await signUp("buyer", "رضا کریمی", "reza@example.com");

      current = hours(60);
      await service.sweep();

      expect((await bid(third.agent, auctionId, 1_600_000)).status).toBe(201);

      await payFine(ali.agent);

      const barred = await bid(ali.agent, auctionId, 1_700_000);

      expect(barred.status).toBe(403);
      expect(barred.body.code).toBe("BIDDER_BARRED");
    });

    it("blocks bidding on every auction until the fine is paid", async () => {
      const { seller, ali } = await scenario();
      const other = await seed(seller.id, {
        title: "کالای دیگر",
        endHours: 100,
      });

      current = hours(60);
      await service.sweep();

      const blocked = await bid(ali.agent, other, 1_000_000);

      expect(blocked.status).toBe(403);
      expect(blocked.body.code).toBe("FINE_UNPAID");

      expect((await payFine(ali.agent)).result.status).toBe(200);
      expect((await bid(ali.agent, other, 1_000_000)).status).toBe(201);
    });

    it("escalates to 20% and suspends the account on the third default", async () => {
      const { ali } = await threeDefaults();

      const rows = await db
        .selectFrom("penalties")
        .select(["amount", "rate_percent"])
        .orderBy("id")
        .execute();

      expect(rows.map((r) => r.rate_percent)).toEqual([10, 20, 20]);
      expect(rows.map((r) => r.amount)).toEqual([200_000, 400_000, 400_000]);

      const user = await db
        .selectFrom("users")
        .select("status")
        .where("id", "=", ali.id)
        .executeTakeFirstOrThrow();

      expect(user.status).toBe("suspended");

      const login = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "ali@example.com", password: "password-123" });

      expect(login.status).toBe(403);
      expect(login.body.code).toBe("ACCOUNT_SUSPENDED");
    });

    it("does not count waived fines when escalating", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");

      await seed(seller.id, {
        title: "کالای اول",
        bids: [{ userId: ali.id, amount: 2_000_000 }],
      });

      current = hours(60);
      await service.sweep();

      const admin = await signInAdmin();

      const first = await db
        .selectFrom("penalties")
        .select("id")
        .executeTakeFirstOrThrow();

      const waived = await admin
        .post(`/api/v1/admin/penalties/${first.id}/waive`)
        .send({ reason: "اشتباه سیستمی" });

      expect(waived.status).toBe(200);

      await seed(seller.id, {
        title: "کالای دوم",
        bids: [{ userId: ali.id, amount: 2_000_000 }],
      });

      await service.sweep();

      const rows = await db
        .selectFrom("penalties")
        .select(["rate_percent", "status"])
        .orderBy("id")
        .execute();

      expect(rows).toEqual([
        { rate_percent: 10, status: "waived" },
        { rate_percent: 10, status: "unpaid" },
      ]);
    });

    it("stops re-opening after two re-openings", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");

      const id = await seed(seller.id, {
        round: 3,
        bids: [{ userId: ali.id, amount: 2_000_000 }],
      });

      current = hours(60);

      expect(await service.sweep()).toMatchObject({
        defaulted: 1,
        reopened: 0,
      });

      const row = await db
        .selectFrom("auctions")
        .select(["round", "end_at"])
        .where("id", "=", id)
        .executeTakeFirstOrThrow();

      expect(row.round).toBe(3);
      expect(row.end_at?.toISOString()).toBe(hours(-1).toISOString());
    });

    it("creates a new settlement for the next bidder when the re-opened round ends", async () => {
      const { maryam } = await scenario();

      current = hours(60);
      await service.sweep();

      current = hours(100);

      const res = await maryam.agent.get("/api/v1/me/settlements");

      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({
        amount: 1_500_000,
        status: "awaiting_payment",
        round: 2,
      });
    });

    it("processes every overdue settlement only once", async () => {
      await scenario();

      current = hours(60);
      await service.sweep();

      expect(await service.sweep()).toMatchObject({
        created: 0,
        defaulted: 0,
        reopened: 0,
      });

      const count = await db
        .selectFrom("penalties")
        .select(sql<number>`count(*)`.as("n"))
        .executeTakeFirstOrThrow();

      expect(Number(count.n)).toBe(1);
    });
  });

  describe("paying a fine", () => {
    it("starts a payment and marks the fine paid after a verified success", async () => {
      const { ali } = await scenario();

      current = hours(60);
      await service.sweep();

      const list = await ali.agent.get("/api/v1/me/penalties");
      const id = list.body.items[0].id as number;
      const started = await ali.agent.post(`/api/v1/penalties/${id}/pay`);

      expect(started.status).toBe(201);

      const ref = started.body.paymentRef as string;

      const info = await ali.agent.get(`/api/v1/payments/${ref}`);

      expect(info.body.payment).toMatchObject({
        kind: "penalty",
        amount: 200_000,
        status: "pending",
        penaltyId: id,
      });

      const done = await ali.agent
        .post(`/api/v1/payments/${ref}/result`)
        .send({ outcome: "success" });

      expect(done.status).toBe(200);
      expect(done.body).toMatchObject({
        status: "succeeded",
        penaltyId: id,
        settlementId: null,
      });

      const row = await db
        .selectFrom("penalties")
        .select(["status", "paid_at"])
        .where("id", "=", id)
        .executeTakeFirstOrThrow();

      expect(row.status).toBe("paid");
      expect(row.paid_at?.toISOString()).toBe(hours(60).toISOString());
    });

    it("keeps the fine unpaid after a failed payment and allows a new attempt", async () => {
      const { ali } = await scenario();

      current = hours(60);
      await service.sweep();

      const failed = await payFine(ali.agent, "failure");

      expect(failed.result.body.status).toBe("failed");
      expect(
        (await ali.agent.get("/api/v1/me/penalties")).body.items[0].status,
      ).toBe("unpaid");

      expect((await payFine(ali.agent, "success")).result.body.status).toBe(
        "succeeded",
      );
    });

    it("refuses to pay a fine twice", async () => {
      const { ali } = await scenario();

      current = hours(60);
      await service.sweep();

      const { id } = await payFine(ali.agent);

      const again = await ali.agent.post(`/api/v1/penalties/${id}/pay`);

      expect(again.status).toBe(409);
      expect(again.body.code).toBe("ALREADY_PAID");
    });

    it("does not let anyone else pay or read the payment", async () => {
      const { ali, maryam } = await scenario();

      current = hours(60);
      await service.sweep();

      const id = (await ali.agent.get("/api/v1/me/penalties")).body.items[0]
        .id as number;

      expect(
        (await maryam.agent.post(`/api/v1/penalties/${id}/pay`)).status,
      ).toBe(404);

      const started = await ali.agent.post(`/api/v1/penalties/${id}/pay`);

      expect(
        (await maryam.agent.get(`/api/v1/payments/${started.body.paymentRef}`))
          .status,
      ).toBe(404);
    });

    it("is for buyers only", async () => {
      const { seller } = await scenario();

      expect((await seller.agent.get("/api/v1/me/penalties")).status).toBe(403);
      expect((await request(app).get("/api/v1/me/penalties")).status).toBe(401);
    });
  });

  describe("administration", () => {
    it("lists fines for administrators only", async () => {
      const { ali } = await scenario();

      current = hours(60);
      await service.sweep();

      const admin = await signInAdmin();

      const res = await admin.get("/api/v1/admin/penalties");

      expect(res.status).toBe(200);
      expect(res.body.items[0]).toMatchObject({
        userName: "علی رضایی",
        userEmail: "ali@example.com",
        amount: 200_000,
      });

      expect(
        (await ali.agent.get("/api/v1/admin/users/suspended")).status,
      ).toBe(403);
    });

    it("waives a fine with a reason and unblocks bidding", async () => {
      const { seller, ali } = await scenario();
      const other = await seed(seller.id, {
        title: "کالای دیگر",
        endHours: 100,
      });

      current = hours(60);
      await service.sweep();

      const admin = await signInAdmin();
      const id = (await ali.agent.get("/api/v1/me/penalties")).body.items[0]
        .id as number;

      const waived = await admin
        .post(`/api/v1/admin/penalties/${id}/waive`)
        .send({ reason: "اختلال در درگاه" });

      expect(waived.status).toBe(200);
      expect(waived.body.penalty).toMatchObject({
        status: "waived",
        waiveReason: "اختلال در درگاه",
      });

      expect((await bid(ali.agent, other, 1_000_000)).status).toBe(201);
    });

    it("requires a reason to waive", async () => {
      const { ali } = await scenario();

      current = hours(60);
      await service.sweep();

      const admin = await signInAdmin();
      const id = (await ali.agent.get("/api/v1/me/penalties")).body.items[0]
        .id as number;

      const res = await admin
        .post(`/api/v1/admin/penalties/${id}/waive`)
        .send({});

      expect(res.status).toBe(422);
      expect(res.body.fields).toHaveProperty("reason");
    });

    it("cannot waive a fine that was already paid", async () => {
      const { ali } = await scenario();

      current = hours(60);
      await service.sweep();

      const { id } = await payFine(ali.agent);
      const admin = await signInAdmin();

      const res = await admin
        .post(`/api/v1/admin/penalties/${id}/waive`)
        .send({ reason: "دلیل کافی" });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("INVALID_STATE");
    });

    it("lists suspended accounts and reactivates them", async () => {
      const { ali } = await threeDefaults();
      const admin = await signInAdmin();

      const list = await admin.get("/api/v1/admin/users/suspended");

      expect(list.status).toBe(200);
      expect(list.body.items.map((u: { email: string }) => u.email)).toEqual([
        "ali@example.com",
      ]);

      expect(
        (await ali.agent.get("/api/v1/admin/users/suspended")).status,
      ).toBe(403);

      const done = await admin.post(`/api/v1/admin/users/${ali.id}/reactivate`);

      expect(done.status).toBe(200);

      const login = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "ali@example.com", password: "password-123" });

      expect(login.status).toBe(200);

      expect(
        (await admin.post(`/api/v1/admin/users/${ali.id}/reactivate`)).status,
      ).toBe(404);
    });
  });

  describe("retention", () => {
    it("hides a paid auction from the public after the retention period", async () => {
      const { seller, ali, auctionId } = await scenario();

      await payOrder(ali.agent, await settlementIdOf(ali.agent));

      expect(
        (await request(app).get(`/api/v1/auctions/${auctionId}`)).status,
      ).toBe(200);

      current = hours(71);
      expect((await service.sweep()).hidden).toBe(0);

      current = hours(73);
      expect((await service.sweep()).hidden).toBe(1);

      expect(
        (await request(app).get(`/api/v1/auctions/${auctionId}`)).status,
      ).toBe(404);

      expect((await request(app).get("/api/v1/auctions")).body.items).toEqual(
        [],
      );

      expect(
        (await ali.agent.get(`/api/v1/auctions/${auctionId}`)).status,
      ).toBe(200);

      const mine = await seller.agent.get("/api/v1/seller/auctions");

      expect(mine.body.items[0].archived).toBe(true);
    });

    it("purges the address a while after shipping", async () => {
      const { seller, ali } = await scenario();
      const id = await settlementIdOf(ali.agent);

      await payOrder(ali.agent, id);

      expect(
        (await seller.agent.post(`/api/v1/settlements/${id}/ship`)).status,
      ).toBe(200);

      current = hours(71);
      expect((await service.sweep()).purged).toBe(0);

      current = hours(73);
      expect((await service.sweep()).purged).toBe(1);

      const view = await ali.agent.get(`/api/v1/settlements/${id}`);

      expect(view.body.settlement).toMatchObject({
        hasAddress: false,
        addressPurged: true,
        address: null,
      });

      const row = await db
        .selectFrom("settlements")
        .select(["recipient_name", "phone", "postal_code", "address"])
        .where("id", "=", id)
        .executeTakeFirstOrThrow();

      expect(row).toEqual({
        recipient_name: null,
        phone: null,
        postal_code: null,
        address: null,
      });
    });

    it("keeps the address of a paid order that was not shipped yet", async () => {
      const { seller, ali } = await scenario();
      const id = await settlementIdOf(ali.agent);

      await payOrder(ali.agent, id);

      current = hours(200);

      expect((await service.sweep()).purged).toBe(0);

      const view = await seller.agent.get(`/api/v1/settlements/${id}`);

      expect(view.body.settlement.address).toMatchObject(address);
    });

    it("does nothing the second time", async () => {
      const { ali } = await scenario();

      await payOrder(ali.agent, await settlementIdOf(ali.agent));

      current = hours(73);
      await service.sweep();

      expect(await service.sweep()).toMatchObject({
        hidden: 0,
        purged: 0,
      });
    });
  });
});
