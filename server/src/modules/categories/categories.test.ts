import { sql } from "kysely";
import type { Insertable } from "kysely";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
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
import { createCategoriesRepository } from "./repository.js";
import { createCategoriesService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn("TEST_DATABASE_URL is not set: the category tests are skipped.");
}

const NOW = new Date("2026-12-25T12:00:00.000Z");
const cheap = { N: 1024, r: 8, p: 1 };

type Agent = ReturnType<typeof request.agent>;

interface PublicCategory {
  slug: string;
  parentSlug: string | null;
  depth: number;
  count: number;
}

interface AdminCategory {
  slug: string;
  parentSlug: string | null;
  depth: number;
  isActive: boolean;
  childCount: number;
  auctionCount: number;
}

describe.skipIf(!url)("category tree API", () => {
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
    slug: string,
    o: {
      status?: "running" | "pending_review";
      hidden?: boolean;
      title?: string;
    } = {},
  ) => {
    const category = await db
      .selectFrom("categories")
      .select("id")
      .where("slug", "=", slug)
      .executeTakeFirstOrThrow();

    const title = o.title ?? `کالا در ${slug}`;
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";
    const status = o.status ?? "running";

    const values: Insertable<AuctionsTable> = {
      seller_id: sellerId,
      category_id: category.id,
      title,
      description,
      search_text: normalizeText(`${title} ${description}`),
      start_price: 1_000_000,
      bid_step: 100_000,
      duration_minutes: 60,
      status,
      published_at: status === "running" ? NOW : null,
      end_at: status === "running" ? new Date(NOW.getTime() + 3_600_000) : null,
      hidden_at: o.hidden ? NOW : null,
    };

    await db.insertInto("auctions").values(values).execute();
  };

  const create = (admin: Agent, body: object) =>
    admin.post("/api/v1/admin/categories").send(body);

  const adminList = async (admin: Agent): Promise<AdminCategory[]> =>
    (await admin.get("/api/v1/admin/categories")).body.items;

  const bySlug = (list: AdminCategory[], slug: string) =>
    list.find((c) => c.slug === slug);

  const goodAuction = {
    title: "ساعت مچی کلاسیک رترو",
    description:
      "ساعت مچی کلاسیک با بدنه‌ی استیل و مکانیزم اتوماتیک، همراه با جعبه‌ی اصلی.",
    startPrice: 1_000_000,
    bidStep: 100_000,
    durationMinutes: 60,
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
      auctions: createAuctionsService(createAuctionsRepository(db), {
        moderator: createRuleBasedModerator(),
        now: () => NOW,
      }),
      categories: createCategoriesService(createCategoriesRepository(db)),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
    });
  });

  beforeEach(async () => {
    await sql`
      truncate table
        penalties,
        payments,
        settlements,
        idempotency_keys,
        bids,
        auctions,
        sessions,
        users
      restart identity cascade
    `.execute(db);
  });

  afterEach(async () => {
    await sql`delete from auctions`.execute(db);

    await sql`
      delete from categories
      where slug like 'test-%' or slug like 'cat-%'
    `.execute(db);
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("GET /categories", () => {
    it("returns the seeded tree with parents and depths", async () => {
      const res = await request(app).get("/api/v1/categories");

      expect(res.status).toBe(200);

      const list: PublicCategory[] = res.body.categories;

      expect(list.find((c) => c.slug === "electronics")).toMatchObject({
        parentSlug: null,
        depth: 1,
      });

      expect(list.find((c) => c.slug === "mobile")).toMatchObject({
        parentSlug: "electronics",
        depth: 2,
      });

      expect(list.find((c) => c.slug === "phones")).toMatchObject({
        parentSlug: "mobile",
        depth: 3,
      });

      expect(list.length).toBeGreaterThanOrEqual(30);
    });

    it("counts published auctions for a category and all its ancestors", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      await seedAuction(seller.id, "phones");
      await seedAuction(seller.id, "phones");
      await seedAuction(seller.id, "tablets");
      await seedAuction(seller.id, "phones", {
        status: "pending_review",
      });
      await seedAuction(seller.id, "phones", { hidden: true });

      const list: PublicCategory[] = (
        await request(app).get("/api/v1/categories")
      ).body.categories;

      const count = (slug: string) => list.find((c) => c.slug === slug)?.count;

      expect(count("phones")).toBe(2);
      expect(count("tablets")).toBe(1);
      expect(count("mobile")).toBe(3);
      expect(count("electronics")).toBe(3);
      expect(count("art")).toBe(0);
    });

    it("hides an inactive category together with its subtree", async () => {
      const admin = await signInAdmin();

      await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      await create(admin, {
        name: "فرزند آزمایشی",
        slug: "test-child",
        parentSlug: "test-root",
      });

      await admin
        .patch("/api/v1/admin/categories/test-root")
        .send({ isActive: false });

      const slugs = (
        await request(app).get("/api/v1/categories")
      ).body.categories.map((c: PublicCategory) => c.slug);

      expect(slugs).not.toContain("test-root");
      expect(slugs).not.toContain("test-child");
      expect(slugs).toContain("electronics");
    });
  });

  describe("administrator management", () => {
    it("lists inactive categories with their child and auction counts", async () => {
      const admin = await signInAdmin();

      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      await create(admin, {
        name: "فرزند آزمایشی",
        slug: "test-child",
        parentSlug: "test-root",
      });

      await seedAuction(seller.id, "test-child", {
        status: "pending_review",
      });

      await admin
        .patch("/api/v1/admin/categories/test-root")
        .send({ isActive: false });

      const list = await adminList(admin);

      expect(bySlug(list, "test-root")).toMatchObject({
        isActive: false,
        childCount: 1,
        auctionCount: 0,
      });

      expect(bySlug(list, "test-child")).toMatchObject({
        childCount: 0,
        auctionCount: 1,
      });
    });

    it("creates a root and a child", async () => {
      const admin = await signInAdmin();

      const root = await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      expect(root.status).toBe(201);

      expect(root.body.category).toMatchObject({
        slug: "test-root",
        parentSlug: null,
        depth: 1,
        isActive: true,
      });

      const child = await create(admin, {
        name: "فرزند آزمایشی",
        slug: "test-child",
        parentSlug: "test-root",
      });

      expect(child.status).toBe(201);

      expect(child.body.category).toMatchObject({
        parentSlug: "test-root",
        depth: 2,
      });
    });

    it("generates a slug when none is given", async () => {
      const admin = await signInAdmin();

      const res = await create(admin, {
        name: "بدون شناسه",
      });

      expect(res.status).toBe(201);
      expect(res.body.category.slug).toMatch(/^cat-[0-9a-f]{8}$/);
    });

    it("rejects a duplicate slug, an invalid slug and an unknown parent", async () => {
      const admin = await signInAdmin();

      await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      const dup = await create(admin, {
        name: "تکراری",
        slug: "test-root",
      });

      expect(dup.status).toBe(409);
      expect(dup.body.code).toBe("CATEGORY_SLUG_TAKEN");

      expect(
        (
          await create(admin, {
            name: "بد",
            slug: "Bad Slug",
          })
        ).status,
      ).toBe(422);

      const orphan = await create(admin, {
        name: "یتیم",
        slug: "test-orphan",
        parentSlug: "no-such-parent",
      });

      expect(orphan.status).toBe(422);
      expect(orphan.body.fields).toHaveProperty("parentSlug");
    });

    it("refuses to go deeper than four levels", async () => {
      const admin = await signInAdmin();

      const ok = await create(admin, {
        name: "سطح چهار",
        slug: "test-d4",
        parentSlug: "phones",
      });

      expect(ok.status).toBe(201);
      expect(ok.body.category.depth).toBe(4);

      const tooDeep = await create(admin, {
        name: "سطح پنج",
        slug: "test-d5",
        parentSlug: "test-d4",
      });

      expect(tooDeep.status).toBe(409);
      expect(tooDeep.body.code).toBe("CATEGORY_TOO_DEEP");
    });

    it("renames, deactivates and reactivates a category", async () => {
      const admin = await signInAdmin();

      await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      await admin
        .patch("/api/v1/admin/categories/test-root")
        .send({ name: "نام تازه" });

      await admin
        .patch("/api/v1/admin/categories/test-root")
        .send({ isActive: false });

      let node = bySlug(await adminList(admin), "test-root");

      expect(node).toMatchObject({ isActive: false });

      const back = await admin
        .patch("/api/v1/admin/categories/test-root")
        .send({ isActive: true });

      expect(back.status).toBe(200);

      node = bySlug(await adminList(admin), "test-root");

      expect(node?.isActive).toBe(true);
    });

    it("answers 404 for an unknown category and 422 for an empty update", async () => {
      const admin = await signInAdmin();

      expect(
        (
          await admin
            .patch("/api/v1/admin/categories/test-nothing")
            .send({ name: "نام تازه" })
        ).status,
      ).toBe(404);

      await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      expect(
        (await admin.patch("/api/v1/admin/categories/test-root").send({}))
          .status,
      ).toBe(422);
    });

    it("moves a category with its whole subtree and updates the depths", async () => {
      const admin = await signInAdmin();

      const a = await create(admin, {
        name: "الف",
        slug: "test-a",
      });

      const b = await create(admin, {
        name: "دسته ب",
        slug: "test-b",
      });

      const b1 = await create(admin, {
        name: "فرزند دسته ب",
        slug: "test-b1",
        parentSlug: "test-b",
      });

      console.log("CREATE TEST-A:", a.status, a.body);
      console.log("CREATE TEST-B:", b.status, b.body);
      console.log("CREATE TEST-B1:", b1.status, b1.body);

      expect(a.status).toBe(201);
      expect(b.status).toBe(201);
      expect(b1.status).toBe(201);

      const moved = await admin
        .post("/api/v1/admin/categories/test-b/move")
        .send({ parentSlug: "test-a" });

      console.log("MOVE RESPONSE:", moved.status, moved.body);

      expect(moved.status).toBe(200);

      const list = await adminList(admin);

      expect(bySlug(list, "test-b")).toMatchObject({
        parentSlug: "test-a",
        depth: 2,
      });

      expect(bySlug(list, "test-b1")).toMatchObject({
        parentSlug: "test-b",
        depth: 3,
      });

      const back = await admin
        .post("/api/v1/admin/categories/test-b/move")
        .send({ parentSlug: null });

      expect(back.status).toBe(200);

      expect(bySlug(await adminList(admin), "test-b1")?.depth).toBe(2);
    });

    it("refuses to move a category into its own subtree", async () => {
      const admin = await signInAdmin();

      await create(admin, {
        name: "الف",
        slug: "test-a",
      });

      await create(admin, {
        name: "الف یک",
        slug: "test-a1",
        parentSlug: "test-a",
      });

      const cycle = await admin
        .post("/api/v1/admin/categories/test-a/move")
        .send({ parentSlug: "test-a1" });

      expect(cycle.status).toBe(409);
      expect(cycle.body.code).toBe("CATEGORY_CYCLE");

      const self = await admin
        .post("/api/v1/admin/categories/test-a/move")
        .send({ parentSlug: "test-a" });

      expect(self.status).toBe(409);
    });

    it("refuses a move that would make the tree too deep", async () => {
      const admin = await signInAdmin();

      const b = await create(admin, { name: "دسته ب", slug: "test-b" });

      const b1 = await create(admin, {
        name: "فرزند دسته ب",
        slug: "test-b1",
        parentSlug: "test-b",
      });

      console.log("CREATE TEST-B:", b.status, b.body);
      console.log("CREATE TEST-B1:", b1.status, b1.body);

      expect(b.status).toBe(201);
      expect(b1.status).toBe(201);

      const res = await admin
        .post("/api/v1/admin/categories/test-b/move")
        .send({ parentSlug: "phones" });

      console.log("MOVE RESPONSE:", res.status, res.body);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("CATEGORY_TOO_DEEP");
    });

    it("deletes an empty category", async () => {
      const admin = await signInAdmin();

      await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      expect(
        (await admin.delete("/api/v1/admin/categories/test-root")).status,
      ).toBe(204);

      expect(bySlug(await adminList(admin), "test-root")).toBeUndefined();
    });

    it("refuses to delete a category that has children or auctions", async () => {
      const admin = await signInAdmin();

      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      await create(admin, {
        name: "فرزند آزمایشی",
        slug: "test-child",
        parentSlug: "test-root",
      });

      await seedAuction(seller.id, "test-child");

      const withChild = await admin.delete(
        "/api/v1/admin/categories/test-root",
      );

      expect(withChild.status).toBe(409);
      expect(withChild.body.code).toBe("CATEGORY_NOT_EMPTY");

      expect(
        (await admin.delete("/api/v1/admin/categories/test-child")).status,
      ).toBe(409);
    });

    it("is for administrators only", async () => {
      const buyer = await signUp("buyer", "خریدار نمونه", "buyer@example.com");

      for (const send of [
        (a: Agent) => a.get("/api/v1/admin/categories"),
        (a: Agent) => a.post("/api/v1/admin/categories").send({ name: "دسته" }),
        (a: Agent) => a.delete("/api/v1/admin/categories/phones"),
      ]) {
        expect((await send(buyer.agent)).status).toBe(403);
        expect((await send(request.agent(app))).status).toBe(401);
      }
    });
  });

  describe("using categories for auctions", () => {
    it("accepts a leaf and rejects a category that has subcategories", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const leaf = await seller.agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, category: "watches" });

      expect(leaf.status).toBe(201);

      expect(leaf.body.auction).toMatchObject({
        category: "watches",
        categoryName: "ساعت مچی و جیبی",
      });

      const parent = await seller.agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, category: "electronics" });

      expect(parent.status).toBe(422);
      expect(parent.body.fields).toHaveProperty("category");
    });

    it("rejects an inactive leaf and a leaf below an inactive parent", async () => {
      const admin = await signInAdmin();

      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      await create(admin, {
        name: "ریشه‌ی آزمایشی",
        slug: "test-root",
      });

      await create(admin, {
        name: "برگ آزمایشی",
        slug: "test-leaf",
        parentSlug: "test-root",
      });

      expect(
        (
          await seller.agent
            .post("/api/v1/auctions")
            .send({ ...goodAuction, category: "test-leaf" })
        ).status,
      ).toBe(201);

      await admin
        .patch("/api/v1/admin/categories/test-leaf")
        .send({ isActive: false });

      expect(
        (
          await seller.agent
            .post("/api/v1/auctions")
            .send({ ...goodAuction, category: "test-leaf" })
        ).status,
      ).toBe(422);

      await admin
        .patch("/api/v1/admin/categories/test-leaf")
        .send({ isActive: true });

      await admin
        .patch("/api/v1/admin/categories/test-root")
        .send({ isActive: false });

      expect(
        (
          await seller.agent
            .post("/api/v1/auctions")
            .send({ ...goodAuction, category: "test-leaf" })
        ).status,
      ).toBe(422);
    });

    it("lists the auctions of a category together with all its descendants", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      await seedAuction(seller.id, "phones", {
        title: "گوشی نمونه",
      });

      await seedAuction(seller.id, "tablets", {
        title: "تبلت نمونه",
      });

      await seedAuction(seller.id, "cameras", {
        title: "دوربین نمونه",
      });

      await seedAuction(seller.id, "art", {
        title: "تابلوی نمونه",
      });

      const titles = async (slug: string): Promise<string[]> =>
        (
          await request(app).get(
            `/api/v1/auctions?category=${slug}&sort=newest`,
          )
        ).body.items
          .map((i: { title: string }) => i.title)
          .sort();

      expect(await titles("mobile")).toEqual(["تبلت نمونه", "گوشی نمونه"]);

      expect(await titles("electronics")).toEqual([
        "تبلت نمونه",
        "دوربین نمونه",
        "گوشی نمونه",
      ]);

      expect(await titles("cameras")).toEqual(["دوربین نمونه"]);
      expect(await titles("no-such-category")).toEqual([]);
    });
  });
});
