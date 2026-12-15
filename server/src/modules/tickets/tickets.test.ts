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
import { createTicketsRepository } from "./repository.js";
import { createTicketsService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the support ticket tests are skipped.",
  );
}

const cheap = { N: 1024, r: 8, p: 1 };
type Agent = ReturnType<typeof request.agent>;

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64),
]);
const goodTicket = {
  category: "technical",
  title: "مشکل در ثبت پیشنهاد",
  message: "هنگام ثبت پیشنهاد خطا دریافت می‌کنم و نتیجه نمی‌گیرم.",
};

describe.skipIf(!url)("support tickets API", () => {
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createApp>;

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
        name: role === "support" ? "پشتیبان نمونه" : "مدیر سامانه",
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

  const open = async (agent: Agent, body: object = goodTicket) => {
    const res = await agent.post("/api/v1/tickets").send(body);
    return {
      res,
      id: res.body.ticket?.id as number,
      messageId: res.body.messageId as number,
    };
  };

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
    app = createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      tickets: createTicketsService(createTicketsRepository(db)),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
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

  describe("creating tickets", () => {
    it("creates a ticket with its first message", async () => {
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const { res } = await open(buyer.agent);
      expect(res.status).toBe(201);
      expect(typeof res.body.messageId).toBe("number");
      expect(res.body.ticket).toMatchObject({
        category: "technical",
        title: goodTicket.title,
        status: "open",
        userName: "علی رضایی",
      });
      expect(res.body.ticket.messages).toHaveLength(1);
      expect(res.body.ticket.messages[0]).toMatchObject({
        fromSupport: false,
        text: goodTicket.message,
        images: [],
      });
    });

    it("validates the fields", async () => {
      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const { res } = await open(buyer.agent, {
        category: "nope",
        title: "abc",
        message: "کوتاه",
      });
      expect(res.status).toBe(422);
      expect(Object.keys(res.body.fields).sort()).toEqual([
        "category",
        "message",
        "title",
      ]);
    });

    it("is for buyers and sellers only", async () => {
      const support = await staff("support", "support@example.com");
      const admin = await staff("admin", "admin@example.com");
      expect(
        (await support.post("/api/v1/tickets").send(goodTicket)).status,
      ).toBe(403);
      expect(
        (await admin.post("/api/v1/tickets").send(goodTicket)).status,
      ).toBe(403);
      expect(
        (await request(app).post("/api/v1/tickets").send(goodTicket)).status,
      ).toBe(401);
    });
  });

  describe("lists and access", () => {
    it("lists only my tickets, newest first", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const maryam = await signUp("seller", "مریم احمدی", "maryam@example.com");
      await open(ali.agent, { ...goodTicket, title: "تیکت اول علی" });
      await open(ali.agent, { ...goodTicket, title: "تیکت دوم علی" });
      await open(maryam.agent, { ...goodTicket, title: "تیکت مریم" });

      const res = await ali.agent.get("/api/v1/tickets");
      expect(res.body.items.map((t: { title: string }) => t.title)).toEqual([
        "تیکت دوم علی",
        "تیکت اول علی",
      ]);
    });

    it("shows support every ticket with the user name and lets it filter by status", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const maryam = await signUp("seller", "مریم احمدی", "maryam@example.com");
      const support = await staff("support", "support@example.com");
      const first = await open(ali.agent);
      await open(maryam.agent, { ...goodTicket, title: "تیکت مریم" });
      await support
        .post(`/api/v1/tickets/${first.id}/messages`)
        .send({ text: "در حال بررسی هستیم." });

      const all = await support.get("/api/v1/support/tickets");
      expect(all.status).toBe(200);
      expect(all.body.items).toHaveLength(2);
      expect(
        all.body.items.map((t: { userName: string }) => t.userName).sort(),
      ).toEqual(["علی رضایی", "مریم احمدی"]);

      const waiting = await support.get("/api/v1/support/tickets?status=open");
      expect(waiting.body.items.map((t: { title: string }) => t.title)).toEqual(
        ["تیکت مریم"],
      );
      const answered = await support.get(
        "/api/v1/support/tickets?status=answered",
      );
      expect(answered.body.items).toHaveLength(1);
      expect(
        (await support.get("/api/v1/support/tickets?status=bogus")).status,
      ).toBe(422);
    });

    it("keeps the support desk away from buyers and guests", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      expect((await ali.agent.get("/api/v1/support/tickets")).status).toBe(403);
      expect((await request(app).get("/api/v1/support/tickets")).status).toBe(
        401,
      );
    });

    it("never lets an administrator read or answer tickets", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const { id } = await open(ali.agent);
      const admin = await staff("admin", "admin@example.com");

      const attempts = [
        admin.get("/api/v1/tickets"),
        admin.get("/api/v1/support/tickets"),
        admin.get(`/api/v1/tickets/${id}`),
        admin
          .post(`/api/v1/tickets/${id}/messages`)
          .send({ text: "پاسخ مدیر" }),
        admin.post(`/api/v1/tickets/${id}/status`).send({ status: "closed" }),
      ];
      for (const attempt of attempts) expect((await attempt).status).toBe(403);

      const detail = await ali.agent.get(`/api/v1/tickets/${id}`);
      expect(detail.body.ticket.messages).toHaveLength(1);
    });

    it("shows a ticket to its owner and to support, and hides it from everyone else", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const stranger = await signUp("buyer", "رضا کریمی", "reza@example.com");
      const support = await staff("support", "support@example.com");
      const { id } = await open(ali.agent);

      expect((await ali.agent.get(`/api/v1/tickets/${id}`)).status).toBe(200);
      expect((await support.get(`/api/v1/tickets/${id}`)).status).toBe(200);
      const hidden = await stranger.agent.get(`/api/v1/tickets/${id}`);
      expect(hidden.status).toBe(404);
      expect(hidden.body.code).toBe("TICKET_NOT_FOUND");
      expect((await ali.agent.get("/api/v1/tickets/9999")).status).toBe(404);
      expect((await ali.agent.get("/api/v1/tickets/abc")).status).toBe(404);
    });
  });

  describe("replies and status", () => {
    it("marks the ticket answered when support replies and open when the user replies", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const support = await staff("support", "support@example.com");
      const { id } = await open(ali.agent);

      const answer = await support
        .post(`/api/v1/tickets/${id}/messages`)
        .send({ text: "لطفاً مرورگر را به‌روز کنید." });
      expect(answer.status).toBe(201);
      expect(answer.body.ticket.status).toBe("answered");
      const last = answer.body.ticket.messages[1];
      expect(last).toMatchObject({
        fromSupport: true,
        authorName: "پشتیبان نمونه",
        text: "لطفاً مرورگر را به‌روز کنید.",
      });

      const follow = await ali.agent
        .post(`/api/v1/tickets/${id}/messages`)
        .send({ text: "انجام دادم ولی نشد." });
      expect(follow.body.ticket.status).toBe("open");
      expect(follow.body.ticket.messages[2].fromSupport).toBe(false);
    });

    it("validates a reply", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const { id } = await open(ali.agent);
      const res = await ali.agent
        .post(`/api/v1/tickets/${id}/messages`)
        .send({ text: " " });
      expect(res.status).toBe(422);
      expect(res.body.fields).toHaveProperty("text");
    });

    it("does not accept messages on a closed ticket until the owner reopens it", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const support = await staff("support", "support@example.com");
      const { id } = await open(ali.agent);

      expect(
        (
          await ali.agent
            .post(`/api/v1/tickets/${id}/status`)
            .send({ status: "closed" })
        ).body.ticket.status,
      ).toBe("closed");

      const blocked = await support
        .post(`/api/v1/tickets/${id}/messages`)
        .send({ text: "پاسخ دیرهنگام" });
      expect(blocked.status).toBe(409);
      expect(blocked.body.code).toBe("TICKET_CLOSED");

      expect(
        (
          await ali.agent
            .post(`/api/v1/tickets/${id}/status`)
            .send({ status: "open" })
        ).body.ticket.status,
      ).toBe("open");
      expect(
        (
          await support
            .post(`/api/v1/tickets/${id}/messages`)
            .send({ text: "پاسخ" })
        ).status,
      ).toBe(201);
    });

    it("lets support close a ticket but not reopen it", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const support = await staff("support", "support@example.com");
      const { id } = await open(ali.agent);

      expect(
        (
          await support
            .post(`/api/v1/tickets/${id}/status`)
            .send({ status: "closed" })
        ).body.ticket.status,
      ).toBe("closed");
      expect(
        (
          await support
            .post(`/api/v1/tickets/${id}/status`)
            .send({ status: "open" })
        ).status,
      ).toBe(403);
      expect(
        (
          await ali.agent
            .post(`/api/v1/tickets/${id}/status`)
            .send({ status: "answered" })
        ).status,
      ).toBe(422);
    });
  });

  describe("images", () => {
    const upload = (
      agent: Agent,
      ticket: number,
      message: number,
      data: Buffer,
      type = "image/png",
    ) =>
      agent
        .put(`/api/v1/tickets/${ticket}/messages/${message}/images`)
        .set("Content-Type", type)
        .send(data);

    it("stores an image on my message and serves it to me and to support", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const support = await staff("support", "support@example.com");
      const { id, messageId } = await open(ali.agent);

      expect((await upload(ali.agent, id, messageId, png)).status).toBe(204);

      const detail = await ali.agent.get(`/api/v1/tickets/${id}`);
      expect(detail.body.ticket.messages[0].images).toEqual([
        `/api/v1/tickets/${id}/messages/${messageId}/images/1`,
      ]);

      for (const agent of [ali.agent, support]) {
        const image = await agent.get(
          `/api/v1/tickets/${id}/messages/${messageId}/images/1`,
        );
        expect(image.status).toBe(200);
        expect(image.headers["content-type"]).toContain("image/png");
        expect(Buffer.isBuffer(image.body) && image.body.equals(png)).toBe(
          true,
        );
      }
    });

    it("accepts at most two images per message", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const { id, messageId } = await open(ali.agent);
      expect((await upload(ali.agent, id, messageId, png)).status).toBe(204);
      expect((await upload(ali.agent, id, messageId, png)).status).toBe(204);
      const third = await upload(ali.agent, id, messageId, png);
      expect(third.status).toBe(409);
      expect(third.body.code).toBe("TOO_MANY_IMAGES");
    });

    it("rejects fake and oversized images", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const { id, messageId } = await open(ali.agent);

      const fake = await upload(
        ali.agent,
        id,
        messageId,
        Buffer.from("not an image"),
      );
      expect(fake.status).toBe(415);
      expect(fake.body.code).toBe("INVALID_IMAGE");

      const huge = await upload(
        ali.agent,
        id,
        messageId,
        Buffer.concat([png, Buffer.alloc(400_000)]),
      );
      expect(huge.status).toBe(413);
    });

    it("lets only the author of a message attach images to it", async () => {
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const support = await staff("support", "support@example.com");
      const stranger = await signUp("buyer", "رضا کریمی", "reza@example.com");
      const { id, messageId } = await open(ali.agent);

      expect((await upload(support, id, messageId, png)).status).toBe(404);
      expect((await upload(stranger.agent, id, messageId, png)).status).toBe(
        404,
      );

      await upload(ali.agent, id, messageId, png);
      expect(
        (
          await stranger.agent.get(
            `/api/v1/tickets/${id}/messages/${messageId}/images/1`,
          )
        ).status,
      ).toBe(404);
    });
  });
});
