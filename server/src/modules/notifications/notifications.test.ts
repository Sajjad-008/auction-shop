import { sql } from "kysely";
import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createApp } from "../../app.js";
import { loadConfig } from "../../config.js";
import { createDb, pingDb } from "../../db/connection.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import { createLogger } from "../../logger.js";
import { createAuctionsRepository } from "../auctions/repository.js";
import { createAuctionsService } from "../auctions/service.js";
import { createBiddingRepository } from "../bidding/repository.js";
import { createBiddingService } from "../bidding/service.js";
import { hashPassword } from "../identity/password.js";
import { createIdentityRepository } from "../identity/repository.js";
import { createIdentityService } from "../identity/service.js";
import { createRuleBasedModerator } from "../moderation/moderator.js";
import { createTicketsRepository } from "../tickets/repository.js";
import { createTicketsService } from "../tickets/service.js";
import { createNotifier } from "./notifier.js";
import { createNotificationsRepository } from "./repository.js";
import { createNotificationsService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the notification tests are skipped.",
  );
}

const NOW = new Date("2026-12-20T12:00:00.000Z");
const cheap = { N: 1024, r: 8, p: 1 };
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

describe.skipIf(!url)("notifications", () => {
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createApp>;
  let notifier: ReturnType<typeof createNotifier>;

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

  const staff = async (
    role: "support" | "admin",
    email: string,
  ): Promise<Agent> => {
    await db
      .insertInto("users")
      .values({
        name: "کارمند نمونه",
        email,
        password_hash: await hashPassword("password-123", cheap),
        role,
      })
      .execute();
    const agent = request.agent(app);
    await agent
      .post("/api/v1/auth/login")
      .send({ email, password: "password-123" });
    return agent;
  };

  const list = async (agent: Agent) =>
    (await agent.get("/api/v1/me/notifications")).body as {
      items: {
        id: string;
        type: string;
        title: string;
        text: string;
        link: string | null;
        read: boolean;
      }[];
      unread: number;
    };

  const publish = async (seller: { agent: Agent }) =>
    (await seller.agent.post("/api/v1/auctions").send(goodAuction)).body.auction
      .id as number;

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;

    const repo = createNotificationsRepository(db);
    notifier = createNotifier(repo);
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
        notifier,
      }),
      bidding: createBiddingService(createBiddingRepository(db), {
        now: () => NOW,
        notifier,
      }),
      tickets: createTicketsService(createTicketsRepository(db), { notifier }),
      notifications: createNotificationsService(repo),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
      bidRateLimit: { windowMs: 60_000, limit: 1000 },
    });
  });

  beforeEach(async () => {
    await sql`truncate table ticket_images, ticket_messages, tickets, penalties, payments, settlements, idempotency_keys, bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("the notification API", () => {
    const add = (userId: number, title: string) =>
      notifier.notify({
        userId,
        type: "system",
        title,
        text: `متن ${title} برای آزمایش`,
        link: "/x",
      });

    it("lists my notifications newest first with the unread count and string ids", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      await add(ali.id, "اول");
      await add(ali.id, "دوم");

      const res = await ali.agent.get("/api/v1/me/notifications");
      expect(res.status).toBe(200);
      expect(res.body.unread).toBe(2);
      expect(res.body.items.map((i: { title: string }) => i.title)).toEqual([
        "دوم",
        "اول",
      ]);
      expect(res.body.items[0]).toMatchObject({
        type: "system",
        read: false,
        link: "/x",
      });
      expect(typeof res.body.items[0].id).toBe("string");
      expect(typeof res.body.items[0].at).toBe("string");
    });

    it("shows nothing of other users and works for every logged-in role", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const maryam = await signUp("seller", "مریم احمدی", "maryam@example.com");
      const admin = await staff("admin", "admin@example.com");
      await add(ali.id, "مال علی");

      expect((await list(maryam.agent)).items).toEqual([]);
      expect((await list(admin)).items).toEqual([]);
      expect((await list(ali.agent)).items).toHaveLength(1);
      expect((await request(app).get("/api/v1/me/notifications")).status).toBe(
        401,
      );
    });

    it("marks one notification as read, idempotently", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      await add(ali.id, "اول");
      await add(ali.id, "دوم");
      const [newest] = (await list(ali.agent)).items;

      expect(
        (await ali.agent.post(`/api/v1/me/notifications/${newest.id}/read`))
          .status,
      ).toBe(204);
      expect(
        (await ali.agent.post(`/api/v1/me/notifications/${newest.id}/read`))
          .status,
      ).toBe(204);
      const after = await list(ali.agent);
      expect(after.unread).toBe(1);
      expect(after.items[0].read).toBe(true);
    });

    it("marks everything as read and deletes a notification", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      await add(ali.id, "اول");
      await add(ali.id, "دوم");

      expect(
        (await ali.agent.post("/api/v1/me/notifications/read-all")).status,
      ).toBe(204);
      const read = await list(ali.agent);
      expect(read.unread).toBe(0);

      expect(
        (await ali.agent.delete(`/api/v1/me/notifications/${read.items[0].id}`))
          .status,
      ).toBe(204);
      expect((await list(ali.agent)).items).toHaveLength(1);
    });

    it("cannot touch the notifications of someone else", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const maryam = await signUp("seller", "مریم احمدی", "maryam@example.com");
      await add(ali.id, "مال علی");
      const [mine] = (await list(ali.agent)).items;

      expect(
        (await maryam.agent.post(`/api/v1/me/notifications/${mine.id}/read`))
          .status,
      ).toBe(404);
      expect(
        (await maryam.agent.delete(`/api/v1/me/notifications/${mine.id}`))
          .status,
      ).toBe(404);
      expect((await list(ali.agent)).items).toHaveLength(1);
      expect(
        (await ali.agent.delete("/api/v1/me/notifications/abc")).status,
      ).toBe(404);
    });

    it("never breaks the caller when saving a notification fails", async () => {
      const onError = vi.fn();
      const failing = createNotifier(
        {
          ...createNotificationsRepository(db),
          insert: async () => {
            throw new Error("disk full");
          },
        },
        onError,
      );
      await expect(
        failing.notify({ userId: 1, type: "system", title: "x", text: "y" }),
      ).resolves.toBeUndefined();
      expect(onError).toHaveBeenCalledTimes(1);
    });
  });

  describe("events", () => {
    it("confirms a bid to the bidder and tells the previous leader they were outbid", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const maryam = await signUp("buyer", "مریم احمدی", "maryam@example.com");
      const id = await publish(seller);

      const bid = (agent: Agent, amount: number) =>
        agent
          .post(`/api/v1/auctions/${id}/bids`)
          .set("Idempotency-Key", `key-${amount}-${Math.random()}`)
          .send({ amount });

      await bid(ali.agent, 1_000_000);
      expect((await list(ali.agent)).items.map((n) => n.type)).toEqual(["bid"]);

      await bid(maryam.agent, 1_100_000);
      const aliItems = (await list(ali.agent)).items;
      expect(aliItems.map((n) => n.type)).toEqual(["outbid", "bid"]);
      expect(aliItems[0].link).toBe(`/auction/${id}`);
      expect((await list(maryam.agent)).items.map((n) => n.type)).toEqual([
        "bid",
      ]);
    });

    it("does not notify anyone when a bid is rejected", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await publish(seller);
      await ali.agent
        .post(`/api/v1/auctions/${id}/bids`)
        .set("Idempotency-Key", "key-too-low-1")
        .send({ amount: 1000 });
      expect((await list(ali.agent)).items).toEqual([]);
    });

    it("tells the seller what the automatic review decided and what the administrator decided later", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const admin = await staff("admin", "admin@example.com");

      const clean = await publish(seller);
      const rejected = await seller.agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, title: "فروش اسلحه کلت قدیمی" });
      const doubtful = await seller.agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, title: "شمشیر تزئینی عتیقه" });

      const items = (await list(seller.agent)).items;
      expect(items).toHaveLength(3);
      expect(items.every((n) => n.type === "system")).toBe(true);
      expect(items.some((n) => n.link === `/auction/${clean}`)).toBe(true);
      expect(items.some((n) => n.text.includes("سلاح"))).toBe(true);

      await admin
        .post(`/api/v1/admin/auctions/${doubtful.body.auction.id}/decision`)
        .send({ decision: "reject", reason: "مغایر با قوانین سایت" });
      const latest = (await list(seller.agent)).items[0];
      expect(latest.text).toContain("مغایر با قوانین سایت");
      expect(rejected.body.auction.status).toBe("rejected");
    });

    it("tells the ticket owner when support replies, and nobody when the owner writes", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const support = await staff("support", "support@example.com");
      const created = await ali.agent.post("/api/v1/tickets").send({
        category: "technical",
        title: "مشکل در ثبت پیشنهاد",
        message: "هنگام ثبت پیشنهاد خطا دریافت می‌کنم و نتیجه نمی‌گیرم.",
      });
      const ticketId = created.body.ticket.id as number;

      expect((await list(ali.agent)).items).toEqual([]);
      await support
        .post(`/api/v1/tickets/${ticketId}/messages`)
        .send({ text: "در حال بررسی هستیم." });
      const items = (await list(ali.agent)).items;
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        type: "support",
        link: `/support/${ticketId}`,
      });

      await ali.agent
        .post(`/api/v1/tickets/${ticketId}/messages`)
        .send({ text: "ممنون، منتظر می‌مانم." });
      expect((await list(ali.agent)).items).toHaveLength(1);
    });
  });
});
