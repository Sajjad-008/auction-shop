import express from "express";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { loadConfig } from "../../config.js";
import { createDb, pingDb } from "../../db/connection.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import { createLogger } from "../../logger.js";
import { createErrorHandler } from "../../middleware/errorHandler.js";
import { createAuth } from "./auth.middleware.js";
import { createIdentityRepository } from "./repository.js";
import { createIdentityService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the authentication API tests are skipped.",
  );
}

const ORIGIN = "http://localhost:5173";
const cheap = { N: 1024, r: 8, p: 1 };
const valid = {
  name: "علی رضایی",
  email: "ali@example.com",
  password: "password-123",
  role: "buyer",
};

const setCookies = (res: request.Response): string[] =>
  (res.headers["set-cookie"] as unknown as string[] | undefined) ?? [];

describe.skipIf(!url)("authentication API", () => {
  let db: ReturnType<typeof createDb>;

  const config = loadConfig({
    CLIENT_ORIGIN: ORIGIN,
    DATABASE_URL: url ?? "postgres://unused",
    LOG_LEVEL: "silent",
  });

  const makeIdentity = () =>
    createIdentityService(createIdentityRepository(db), {
      passwordParams: cheap,
    });

  const makeApp = (limits = { windowMs: 60_000, limit: 1000 }) =>
    createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: makeIdentity(),
      authRateLimit: limits,
    });

  const register = (app: ReturnType<typeof makeApp>, body: object = valid) =>
    request(app).post("/api/v1/auth/register").send(body);

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
  });

  beforeEach(async () => {
    await sql`truncate table sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("POST /register", () => {
    it("creates a buyer, returns the public user and sets an HttpOnly cookie", async () => {
      const res = await register(makeApp());
      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({
        name: valid.name,
        email: valid.email,
        role: "buyer",
      });
      expect(typeof res.body.user.id).toBe("number");
      expect(JSON.stringify(res.body)).not.toMatch(/password/i);

      const cookie = setCookies(res)[0];
      expect(cookie).toContain("ojbaha_session=");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Lax");
    });

    it("stores a hash, never the password", async () => {
      await register(makeApp());
      const row = await db
        .selectFrom("users")
        .select("password_hash")
        .executeTakeFirstOrThrow();
      expect(row.password_hash).not.toBe(valid.password);
      expect(row.password_hash.startsWith("scrypt$")).toBe(true);
    });

    it("stores the e-mail in lower case", async () => {
      await register(makeApp(), { ...valid, email: " Ali@Example.COM " });
      const row = await db
        .selectFrom("users")
        .select("email")
        .executeTakeFirstOrThrow();
      expect(row.email).toBe("ali@example.com");
    });

    it("accepts the seller role", async () => {
      const res = await register(makeApp(), { ...valid, role: "seller" });
      expect(res.body.user.role).toBe("seller");
    });

    it("rejects the admin role", async () => {
      const res = await register(makeApp(), { ...valid, role: "admin" });
      expect(res.status).toBe(422);
      expect(res.body.code).toBe("VALIDATION_ERROR");
      expect(res.body.fields.role).toBeTruthy();
    });

    it("rejects invalid fields with one message per field", async () => {
      const res = await register(makeApp(), {
        ...valid,
        email: "abc",
        password: "123",
      });
      expect(res.status).toBe(422);
      expect(Object.keys(res.body.fields).sort()).toEqual([
        "email",
        "password",
      ]);
    });

    it("rejects a duplicate e-mail regardless of letter case", async () => {
      const app = makeApp();
      await register(app);
      const res = await register(app, { ...valid, email: "ALI@example.com" });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("EMAIL_TAKEN");
    });
  });

  describe("POST /login", () => {
    it("logs in with the right credentials", async () => {
      const app = makeApp();
      await register(app);
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "Ali@Example.com", password: valid.password });
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(valid.email);
      expect(setCookies(res)[0]).toContain("ojbaha_session=");
    });

    it("gives the same answer for a wrong password and an unknown e-mail", async () => {
      const app = makeApp();
      await register(app);
      const wrong = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: valid.email, password: "wrong-password" });
      const unknown = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "nobody@example.com", password: "wrong-password" });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.body.code).toBe("INVALID_CREDENTIALS");
      expect(wrong.body.message).toBe(unknown.body.message);
    });

    it("refuses a suspended account only after the credentials are correct", async () => {
      const app = makeApp();
      await register(app);
      await db.updateTable("users").set({ status: "suspended" }).execute();

      const right = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: valid.email, password: valid.password });
      expect(right.status).toBe(403);
      expect(right.body.code).toBe("ACCOUNT_SUSPENDED");

      const wrong = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: valid.email, password: "wrong-password" });
      expect(wrong.status).toBe(401);
    });

    it("limits repeated attempts", async () => {
      const app = makeApp({ windowMs: 60_000, limit: 3 });
      for (let i = 0; i < 3; i += 1) {
        const res = await request(app)
          .post("/api/v1/auth/login")
          .send({ email: valid.email, password: "wrong-password" });
        expect(res.status).toBe(401);
      }
      const blocked = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: valid.email, password: "wrong-password" });
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe("TOO_MANY_REQUESTS");
    });
  });

  describe("session", () => {
    it("returns the current user on /me and 401 without a session", async () => {
      const app = makeApp();
      const agent = request.agent(app);
      await agent.post("/api/v1/auth/register").send(valid);

      const me = await agent.get("/api/v1/auth/me");
      expect(me.status).toBe(200);
      expect(me.body.user.email).toBe(valid.email);

      const anonymous = await request(app).get("/api/v1/auth/me");
      expect(anonymous.status).toBe(401);
      expect(anonymous.body.code).toBe("UNAUTHENTICATED");
    });

    it("ends the session on logout", async () => {
      const agent = request.agent(makeApp());
      await agent.post("/api/v1/auth/register").send(valid);
      const out = await agent.post("/api/v1/auth/logout");
      expect(out.status).toBe(204);
      expect((await agent.get("/api/v1/auth/me")).status).toBe(401);
    });

    it("rejects an expired session", async () => {
      const agent = request.agent(makeApp());
      await agent.post("/api/v1/auth/register").send(valid);
      await db
        .updateTable("sessions")
        .set({ expires_at: new Date(Date.now() - 1000) })
        .execute();
      expect((await agent.get("/api/v1/auth/me")).status).toBe(401);
    });

    it("blocks a session as soon as the account is suspended", async () => {
      const agent = request.agent(makeApp());
      await agent.post("/api/v1/auth/register").send(valid);
      await db.updateTable("users").set({ status: "suspended" }).execute();
      const me = await agent.get("/api/v1/auth/me");
      expect(me.status).toBe(403);
      expect(me.body.code).toBe("ACCOUNT_SUSPENDED");
    });

    it("does not store the raw session token", async () => {
      const res = await register(makeApp());
      const token = setCookies(res)[0].split(";")[0].split("=")[1];
      const row = await db
        .selectFrom("sessions")
        .select("id")
        .executeTakeFirstOrThrow();
      expect(row.id).not.toBe(token);
    });
  });

  describe("origin check", () => {
    it("rejects a state-changing request from another origin", async () => {
      const res = await request(makeApp())
        .post("/api/v1/auth/register")
        .set("Origin", "https://evil.example")
        .send(valid);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("ORIGIN_NOT_ALLOWED");
    });

    it("accepts the configured origin", async () => {
      const res = await request(makeApp())
        .post("/api/v1/auth/register")
        .set("Origin", ORIGIN)
        .send(valid);
      expect(res.status).toBe(201);
    });
  });

  describe("requireRole", () => {
    it("lets matching roles through and rejects everyone else", async () => {
      const registered = await register(makeApp(), {
        ...valid,
        role: "seller",
      });
      const cookie = setCookies(registered)[0].split(";")[0];

      const auth = createAuth(makeIdentity());
      const guarded = express();
      guarded.get("/seller-only", auth.requireRole("seller"), (_req, res) => {
        res.json({ ok: true });
      });
      guarded.get("/admin-only", auth.requireRole("admin"), (_req, res) => {
        res.json({ ok: true });
      });
      guarded.use(createErrorHandler(createLogger("silent")));

      expect(
        (await request(guarded).get("/seller-only").set("Cookie", cookie))
          .status,
      ).toBe(200);

      const forbidden = await request(guarded)
        .get("/admin-only")
        .set("Cookie", cookie);
      expect(forbidden.status).toBe(403);
      expect(forbidden.body.code).toBe("FORBIDDEN");

      expect((await request(guarded).get("/seller-only")).status).toBe(401);
    });
  });
});
