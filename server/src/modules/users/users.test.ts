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
import { createAuditor } from "../audit/auditor.js";
import { createAuditRepository } from "../audit/repository.js";
import { createAuditService } from "../audit/service.js";
import { hashPassword } from "../identity/password.js";
import { createIdentityRepository } from "../identity/repository.js";
import { createIdentityService } from "../identity/service.js";
import { createRuleBasedModerator } from "../moderation/moderator.js";
import { createUsersRepository } from "./repository.js";
import { createUsersService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the user management tests are skipped.",
  );
}

const cheap = { N: 1024, r: 8, p: 1 };
type Agent = ReturnType<typeof request.agent>;

describe.skipIf(!url)("user management and the audit log", () => {
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createApp>;

  const config = loadConfig({
    CLIENT_ORIGIN: "http://localhost:5173",
    DATABASE_URL: url ?? "postgres://unused",
    LOG_LEVEL: "silent",
  });

  const insertStaff = async (
    role: "admin" | "support",
    email: string,
    name: string,
  ) =>
    (
      await db
        .insertInto("users")
        .values({
          name,
          email,
          password_hash: await hashPassword("password-123", cheap),
          role,
        })
        .returning("id")
        .executeTakeFirstOrThrow()
    ).id;

  const loginAs = async (email: string): Promise<Agent> => {
    const agent = request.agent(app);
    await agent
      .post("/api/v1/auth/login")
      .send({ email, password: "password-123" });
    return agent;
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

  const setup = async () => {
    const adminId = await insertStaff(
      "admin",
      "admin@example.com",
      "مدیر سامانه",
    );
    const admin = await loginAs("admin@example.com");
    const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
    const maryam = await signUp("seller", "مریم احمدی", "maryam@example.com");
    return { adminId, admin, ali, maryam };
  };

  const suspend = (
    admin: Agent,
    id: number,
    reason = "رفتار مشکوک در مزایده‌ها",
  ) => admin.post(`/api/v1/admin/users/${id}/suspend`).send({ reason });

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;

    const auditRepo = createAuditRepository(db);
    const auditor = createAuditor(auditRepo);
    app = createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      auctions: createAuctionsService(createAuctionsRepository(db), {
        moderator: createRuleBasedModerator(),
        auditor,
      }),
      users: createUsersService(createUsersRepository(db), { auditor }),
      audit: createAuditService(auditRepo),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
    });
  });

  beforeEach(async () => {
    await sql`truncate table audit_log, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("GET /admin/users", () => {
    it("lists users newest first without any secret", async () => {
      const { admin } = await setup();
      const res = await admin.get("/api/v1/admin/users");
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 3 });
      expect(res.body.items.map((u: { email: string }) => u.email)).toEqual([
        "maryam@example.com",
        "ali@example.com",
        "admin@example.com",
      ]);
      expect(res.body.items[0]).toMatchObject({
        name: "مریم احمدی",
        role: "seller",
        status: "active",
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt/i);
    });

    it("searches the name and the e-mail, ignoring letter case", async () => {
      const { admin } = await setup();
      const byEmail = await admin.get("/api/v1/admin/users?q=ALI");
      expect(byEmail.body.items.map((u: { email: string }) => u.email)).toEqual(
        ["ali@example.com"],
      );
      const byName = await admin.get(
        `/api/v1/admin/users?q=${encodeURIComponent("مریم")}`,
      );
      expect(byName.body.items).toHaveLength(1);
      expect((await admin.get("/api/v1/admin/users?q=%25")).body.total).toBe(0);
    });

    it("filters by role and by status", async () => {
      const { admin, ali } = await setup();
      expect(
        (await admin.get("/api/v1/admin/users?role=seller")).body.total,
      ).toBe(1);
      await suspend(admin, ali.id);
      const suspended = await admin.get("/api/v1/admin/users?status=suspended");
      expect(
        suspended.body.items.map((u: { email: string }) => u.email),
      ).toEqual(["ali@example.com"]);
    });

    it("paginates and validates the query", async () => {
      const { admin } = await setup();
      const second = await admin.get("/api/v1/admin/users?pageSize=2&page=2");
      expect(second.body.items).toHaveLength(1);
      expect(second.body).toMatchObject({ page: 2, pageSize: 2, total: 3 });
      expect(
        (await admin.get("/api/v1/admin/users?role=Bad%20Role%21")).status,
      ).toBe(422);
    });

    it("is for administrators only", async () => {
      const { ali } = await setup();
      expect((await ali.agent.get("/api/v1/admin/users")).status).toBe(403);
      expect((await request(app).get("/api/v1/admin/users")).status).toBe(401);
    });
  });

  describe("suspending and reactivating", () => {
    it("suspends a user: the current session and new logins are refused", async () => {
      const { admin, ali } = await setup();
      const res = await suspend(admin, ali.id);
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ id: ali.id, status: "suspended" });

      expect((await ali.agent.get("/api/v1/auth/me")).status).toBe(403);
      const login = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "ali@example.com", password: "password-123" });
      expect(login.status).toBe(403);
      expect(login.body.code).toBe("ACCOUNT_SUSPENDED");
    });

    it("needs a reason", async () => {
      const { admin, ali } = await setup();
      const res = await admin
        .post(`/api/v1/admin/users/${ali.id}/suspend`)
        .send({});
      expect(res.status).toBe(422);
      expect(res.body.fields).toHaveProperty("reason");
    });

    it("refuses to suspend oneself or another administrator", async () => {
      const { adminId, admin } = await setup();
      const otherAdmin = await insertStaff(
        "admin",
        "admin2@example.com",
        "مدیر دوم",
      );

      const self = await suspend(admin, adminId);
      expect(self.status).toBe(409);
      expect(self.body.code).toBe("CANNOT_SUSPEND_SELF");
      const other = await suspend(admin, otherAdmin);
      expect(other.status).toBe(409);
      expect(other.body.code).toBe("CANNOT_SUSPEND_ADMIN");
    });

    it("can suspend a support agent, answers 404 for unknown users and 409 for a repeat", async () => {
      const { admin, ali } = await setup();
      const supportId = await insertStaff(
        "support",
        "support@example.com",
        "پشتیبان نمونه",
      );
      expect((await suspend(admin, supportId)).status).toBe(200);

      const unknown = await suspend(admin, 9999);
      expect(unknown.status).toBe(404);
      expect(unknown.body.code).toBe("USER_NOT_FOUND");

      await suspend(admin, ali.id);
      const again = await suspend(admin, ali.id);
      expect(again.status).toBe(409);
      expect(again.body.code).toBe("INVALID_STATE");
    });

    it("reactivates a suspended user, who can then log in again", async () => {
      const { admin, ali } = await setup();
      await suspend(admin, ali.id);
      const done = await admin.post(`/api/v1/admin/users/${ali.id}/reactivate`);
      expect(done.status).toBe(200);
      expect(done.body.user.status).toBe("active");

      const login = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "ali@example.com", password: "password-123" });
      expect(login.status).toBe(200);
      expect(
        (await admin.post(`/api/v1/admin/users/${ali.id}/reactivate`)).status,
      ).toBe(404);
    });

    it("is for administrators only", async () => {
      const { ali, maryam } = await setup();
      expect((await suspend(ali.agent, maryam.id)).status).toBe(403);
      expect(
        (await ali.agent.post(`/api/v1/admin/users/${maryam.id}/reactivate`))
          .status,
      ).toBe(403);
    });
  });

  describe("audit log", () => {
    it("records suspensions and reactivations with the administrator and the reason, newest first", async () => {
      const { admin, ali } = await setup();
      await suspend(admin, ali.id);
      await admin.post(`/api/v1/admin/users/${ali.id}/reactivate`);

      const res = await admin.get("/api/v1/admin/audit");
      expect(res.status).toBe(200);
      expect(res.body.items.map((i: { action: string }) => i.action)).toEqual([
        "user.reactivate",
        "user.suspend",
      ]);
      expect(res.body.items[1]).toMatchObject({
        actorName: "مدیر سامانه",
        targetType: "user",
        targetId: ali.id,
        detail: "رفتار مشکوک در مزایده‌ها",
      });
      expect(typeof res.body.items[0].at).toBe("string");
    });

    it("records the decisions on auctions", async () => {
      const { admin, maryam } = await setup();
      const created = await maryam.agent.post("/api/v1/auctions").send({
        title: "شمشیر تزئینی عتیقه",
        category: "watches",
        description:
          "شمشیر تزئینی قدیمی که فقط برای دکور خانه استفاده می‌شود و تیز نیست.",
        startPrice: 1_000_000,
        bidStep: 100_000,
        durationMinutes: 60,
      });
      const id = created.body.auction.id as number;
      await admin
        .post(`/api/v1/admin/auctions/${id}/decision`)
        .send({ decision: "reject", reason: "مغایر با قوانین" });

      const latest = (await admin.get("/api/v1/admin/audit")).body.items[0];
      expect(latest).toMatchObject({
        action: "auction.reject",
        targetType: "auction",
        targetId: id,
        detail: "مغایر با قوانین",
      });
    });

    it("is for administrators only", async () => {
      const { ali } = await setup();
      expect((await ali.agent.get("/api/v1/admin/audit")).status).toBe(403);
      expect((await request(app).get("/api/v1/admin/audit")).status).toBe(401);
    });

    it("never breaks the action when writing the log fails", async () => {
      const onError = vi.fn();
      const failing = createAuditor(
        {
          ...createAuditRepository(db),
          insert: async () => {
            throw new Error("disk full");
          },
        },
        onError,
      );
      await expect(
        failing.record({
          actorId: 1,
          action: "x",
          targetType: "user",
          targetId: 1,
        }),
      ).resolves.toBeUndefined();
      expect(onError).toHaveBeenCalledTimes(1);
    });
  });
});
