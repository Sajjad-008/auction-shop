import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
import { hashPassword } from "../identity/password.js";
import { createIdentityRepository } from "../identity/repository.js";
import { createIdentityService } from "../identity/service.js";
import { createRuleBasedModerator } from "./moderator.js";
import { createCachedRulesProvider } from "./rulesProvider.js";
import { createTermsRepository } from "./termsRepository.js";
import { createTermsService } from "./termsService.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the moderation terms tests are skipped.",
  );
}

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

describe.skipIf(!url)("administrator-managed prohibited terms", () => {
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createApp>;
  let provider: ReturnType<typeof createCachedRulesProvider>;

  const config = loadConfig({
    CLIENT_ORIGIN: "http://localhost:5173",
    DATABASE_URL: url ?? "postgres://unused",
    LOG_LEVEL: "silent",
  });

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

  const signUpSeller = async () => {
    const agent = request.agent(app);
    await agent
      .post("/api/v1/auth/register")
      .send({
        name: "فروشنده نمونه",
        email: "seller@example.com",
        password: "password-123",
        role: "seller",
      });
    return agent;
  };

  const add = (admin: Agent, kind: string, term: string) =>
    admin.post("/api/v1/admin/moderation/terms").send({ kind, term });

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;

    const termsRepo = createTermsRepository(db);
    const auditRepo = createAuditRepository(db);
    provider = createCachedRulesProvider(termsRepo, 60_000);
    app = createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      auctions: createAuctionsService(createAuctionsRepository(db), {
        moderator: createRuleBasedModerator(provider),
      }),
      moderationTerms: createTermsService(termsRepo, {
        provider,
        auditor: createAuditor(auditRepo),
      }),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
    });
  });

  beforeEach(async () => {
    await sql`truncate table audit_log, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
    await sql`delete from moderation_terms where created_by is not null`.execute(
      db,
    );
    provider.invalidate();
  });

  afterAll(async () => {
    await db.destroy();
  });

  it("lists the default terms with their kinds", async () => {
    const admin = await signInAdmin();
    const res = await admin.get("/api/v1/admin/moderation/terms");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "weapons", term: "اسلحه" }),
        expect.objectContaining({ kind: "weak", term: "شمشیر" }),
      ]),
    );
  });

  it("applies a new term to new auctions at once", async () => {
    const admin = await signInAdmin();
    const seller = await signUpSeller();
    expect(
      (
        await seller
          .post("/api/v1/auctions")
          .send({ ...goodAuction, title: "کالای آزمایشی ممنوع" })
      ).body.auction.status,
    ).toBe("running");

    const created = await add(admin, "illegal", "آزمایشی ممنوع");
    expect(created.status).toBe(201);
    expect(created.body.term).toMatchObject({
      kind: "illegal",
      term: "آزمایشی ممنوع",
    });

    const blocked = await seller
      .post("/api/v1/auctions")
      .send({ ...goodAuction, title: "کالای آزمایشی ممنوع" });
    expect(blocked.body.auction.status).toBe("rejected");
  });

  it("stops applying a term once it is removed", async () => {
    const admin = await signInAdmin();
    const seller = await signUpSeller();
    const created = await add(admin, "illegal", "آزمایشی ممنوع");
    expect(
      (
        await admin.delete(
          `/api/v1/admin/moderation/terms/${created.body.term.id}`,
        )
      ).status,
    ).toBe(204);

    const res = await seller
      .post("/api/v1/auctions")
      .send({ ...goodAuction, title: "کالای آزمایشی ممنوع" });
    expect(res.body.auction.status).toBe("running");
    expect(
      (
        await admin.delete(
          `/api/v1/admin/moderation/terms/${created.body.term.id}`,
        )
      ).status,
    ).toBe(404);
  });

  it("refuses duplicates, even in another letter case or with Arabic letters", async () => {
    const admin = await signInAdmin();
    const dup = await add(admin, "weapons", "GUN");
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("TERM_EXISTS");
    expect((await add(admin, "weak", "كلت")).status).toBe(409);
  });

  it("validates the kind and the term", async () => {
    const admin = await signInAdmin();
    const res = await add(admin, "other", "ا");
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.fields).sort()).toEqual(["kind", "term"]);
    const symbols = await add(admin, "weak", "!!");
    expect(symbols.status).toBe(422);
    expect(symbols.body.fields).toHaveProperty("term");
  });

  it("is for administrators only", async () => {
    const seller = await signUpSeller();
    expect((await seller.get("/api/v1/admin/moderation/terms")).status).toBe(
      403,
    );
    expect((await add(seller, "weak", "خنجر تازه")).status).toBe(403);
    expect(
      (await request(app).get("/api/v1/admin/moderation/terms")).status,
    ).toBe(401);
  });

  it("records additions and removals in the audit log", async () => {
    const admin = await signInAdmin();
    const created = await add(admin, "illegal", "آزمایشی ممنوع");
    await admin.delete(
      `/api/v1/admin/moderation/terms/${created.body.term.id}`,
    );
    const rows = await db
      .selectFrom("audit_log")
      .select(["action", "detail"])
      .orderBy("id")
      .execute();
    expect(rows).toEqual([
      { action: "moderation.term.add", detail: "illegal: آزمایشی ممنوع" },
      { action: "moderation.term.remove", detail: "illegal: آزمایشی ممنوع" },
    ]);
  });
});
