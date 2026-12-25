import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../../db/connection.js";
import type { Role } from "../../db/types.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import { buildFullApp, cheapScrypt } from "../../test/fullApp.js";
import { hashPassword } from "../identity/password.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the dashboard tests are skipped.",
  );
}

type Agent = ReturnType<typeof request.agent>;

const goodAuction = {
  title: "ساعت مچی کلاسیک رترو",
  category: "watches",
  description:
    "ساعت مچی کلاسیک با بدنه‌ی استیل و مکانیزم اتوماتیک، همراه با جعبه‌ی اصلی.",
  startPrice: 1_000_000,
  bidStep: 100_000,
  durationMinutes: 60,
};

describe.skipIf(!url)("dashboard statistics", () => {
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof buildFullApp>["app"];

  const addUser = async (
    role: Role,
    email: string,
  ): Promise<{ id: number; agent: Agent }> => {
    const row = await db
      .insertInto("users")
      .values({
        name: `کاربر ${email}`,
        email,
        password_hash: await hashPassword("password-123", cheapScrypt),
        role,
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    const agent = request.agent(app);
    await agent
      .post("/api/v1/auth/login")
      .send({ email, password: "password-123" });
    return { id: row.id, agent };
  };

  const bid = (agent: Agent, auctionId: number, amount: number) =>
    agent
      .post(`/api/v1/auctions/${auctionId}/bids`)
      .set("Idempotency-Key", `key-${auctionId}-${amount}-${Math.random()}`)
      .send({ amount });

  const setup = async () => {
    const admin = await addUser("admin", "admin@example.com");
    const moderator = await addUser("moderator", "mod@example.com");
    const seller = await addUser("seller", "seller@example.com");
    const ali = await addUser("buyer", "ali@example.com");
    const maryam = await addUser("buyer", "maryam@example.com");
    const created = await seller.agent
      .post("/api/v1/auctions")
      .send(goodAuction);
    const auctionId = created.body.auction.id as number;
    await bid(ali.agent, auctionId, 1_000_000);
    await bid(maryam.agent, auctionId, 1_100_000);
    return { admin, moderator, seller, ali, maryam, auctionId };
  };

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
    app = buildFullApp(db, url!).app;
  });

  beforeEach(async () => {
    await sql`truncate table users restart identity cascade`.execute(db);
  });

  afterAll(async () => {
    await db.destroy();
  });

  it("counts users, roles, auctions, bids of the week and images waiting for review for the administrator", async () => {
    const { admin } = await setup();
    const res = await admin.agent.get("/api/v1/admin/stats");
    expect(res.status).toBe(200);
    expect(res.body.users).toMatchObject({ total: 5, suspended: 0 });
    expect(res.body.users.byRole).toEqual(
      expect.arrayContaining([
        { key: "buyer", n: 2 },
        { key: "admin", n: 1 },
      ]),
    );
    expect(res.body.auctions.active).toBe(1);
    expect(res.body.auctions.byStatus).toEqual([{ key: "running", n: 1 }]);
    expect(res.body.pendingImages).toBe(0);
    expect(res.body.bidsPerDay).toHaveLength(7);
    expect(res.body.bidsPerDay[6].n).toBe(2);
    expect(res.body.bidsPerDay[0].n).toBe(0);
  });

  it("follows changes: a suspended user and a waiting image show up", async () => {
    const { admin, ali, seller, auctionId } = await setup();
    await db
      .updateTable("users")
      .set({ status: "suspended" })
      .where("id", "=", ali.id)
      .execute();
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(32),
    ]);
    await seller.agent
      .post(`/api/v1/auctions/${auctionId}/images`)
      .set("Content-Type", "image/png")
      .send(png);
    await db
      .updateTable("auction_images")
      .set({ review_status: "pending" })
      .execute();

    const res = await admin.agent.get("/api/v1/admin/stats");
    expect(res.body.users.suspended).toBe(1);
    expect(res.body.pendingImages).toBe(1);
  });

  it("is available to the moderator, but not to the buyer or a guest", async () => {
    const { moderator, ali } = await setup();
    expect((await moderator.agent.get("/api/v1/admin/stats")).status).toBe(200);
    expect((await ali.agent.get("/api/v1/admin/stats")).status).toBe(403);
    expect((await request(app).get("/api/v1/admin/stats")).status).toBe(401);
  });

  it("tells a buyer how many auctions they lead and in how many they were outbid", async () => {
    const { ali, maryam } = await setup();
    const first = (await ali.agent.get("/api/v1/me/stats")).body;
    expect(first).toMatchObject({
      bidsPlaced: 1,
      leading: 0,
      outbid: 1,
      favorites: 0,
      unreadNotifications: expect.any(Number),
      orders: [],
    });
    const second = (await maryam.agent.get("/api/v1/me/stats")).body;
    expect(second).toMatchObject({ bidsPlaced: 1, leading: 1, outbid: 0 });
  });

  it("counts favorites and unread notifications of the buyer", async () => {
    const { ali, auctionId } = await setup();
    await ali.agent.put(`/api/v1/me/favorites/${auctionId}`);
    const stats = (await ali.agent.get("/api/v1/me/stats")).body;
    expect(stats.favorites).toBe(1);
    expect(stats.unreadNotifications).toBeGreaterThanOrEqual(2);
  });

  it("shows a seller only their own numbers", async () => {
    const { seller } = await setup();
    const other = await addUser("seller", "other@example.com");
    const mine = (await seller.agent.get("/api/v1/seller/stats")).body;
    expect(mine.auctions).toEqual([{ key: "running", n: 1 }]);
    expect(mine.totalBids).toBe(2);
    expect(mine.bidsPerDay).toHaveLength(7);
    expect(mine.bidsPerDay[6].n).toBe(2);

    const theirs = (await other.agent.get("/api/v1/seller/stats")).body;
    expect(theirs).toMatchObject({ auctions: [], totalBids: 0 });
    expect(theirs.bidsPerDay.every((d: { n: number }) => d.n === 0)).toBe(true);
  });

  describe("all orders", () => {
    const addOrders = async (
      auctionId: number,
      sellerId: number,
      winnerId: number,
    ) => {
      await db
        .insertInto("settlements")
        .values([
          {
            auction_id: auctionId,
            seller_id: sellerId,
            winner_id: winnerId,
            amount: 1_100_000,
            status: "awaiting_payment",
            due_at: new Date(Date.now() + 3_600_000),
            round: 1,
          },
          {
            auction_id: auctionId,
            seller_id: sellerId,
            winner_id: winnerId,
            amount: 1_200_000,
            status: "paid",
            due_at: new Date(Date.now() + 3_600_000),
            round: 2,
          },
        ])
        .execute();
    };

    it("lists every order with its auction and both parties, newest first, and totals by status in the statistics", async () => {
      const { admin, seller, maryam, auctionId } = await setup();
      await addOrders(auctionId, seller.id, maryam.id);

      const res = await admin.agent.get("/api/v1/admin/orders");
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 2 });
      expect(res.body.items[0]).toMatchObject({
        status: "paid",
        round: 2,
        title: goodAuction.title,
        amount: 1_200_000,
      });
      expect(res.body.items[0].winnerName).toContain("maryam");
      expect(res.body.items[0].sellerName).toContain("seller");

      const stats = (await admin.agent.get("/api/v1/admin/stats")).body;
      expect(stats.orders).toEqual(
        expect.arrayContaining([{ key: "paid", n: 1, amount: 1_200_000 }]),
      );
    });

    it("filters by status, paginates and validates the query", async () => {
      const { admin, seller, maryam, auctionId } = await setup();
      await addOrders(auctionId, seller.id, maryam.id);

      const paid = await admin.agent.get("/api/v1/admin/orders?status=paid");
      expect(paid.body.total).toBe(1);
      const paged = await admin.agent.get(
        "/api/v1/admin/orders?pageSize=1&page=2",
      );
      expect(paged.body.items).toHaveLength(1);
      expect(
        (await admin.agent.get("/api/v1/admin/orders?status=DROP%20TABLE"))
          .status,
      ).toBe(422);
    });

    it("is for administrators only, not even moderators", async () => {
      const { moderator, seller } = await setup();
      expect((await moderator.agent.get("/api/v1/admin/orders")).status).toBe(
        403,
      );
      expect((await seller.agent.get("/api/v1/admin/orders")).status).toBe(403);
    });
  });
});
