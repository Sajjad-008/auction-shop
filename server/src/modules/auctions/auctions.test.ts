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
import { hashPassword } from "../identity/password.js";
import { createIdentityRepository } from "../identity/repository.js";
import { createIdentityService } from "../identity/service.js";
import { approveAllImages } from "../moderation/imageModerator.js";
import { createRuleBasedModerator } from "../moderation/moderator.js";
import type { ContentModerator } from "../moderation/moderator.js";
import { normalizeText } from "../moderation/normalize.js";
import { createAuctionsRepository } from "./repository.js";
import { createAuctionsService } from "./service.js";
import { createCategoriesRepository } from "../categories/repository.js";
import { createCategoriesService } from "../categories/service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the catalog API tests are skipped.",
  );
}

const NOW = new Date("2026-12-10T12:00:00.000Z");
const minutes = (value: number) => new Date(NOW.getTime() + value * 60_000);
const cheap = { N: 1024, r: 8, p: 1 };

const goodAuction = {
  title: "ساعت مچی کلاسیک رترو",
  category: "watches",
  description:
    "ساعت مچی کلاسیک با بدنه‌ی استیل و مکانیزم اتوماتیک، همراه با جعبه‌ی اصلی.",
  startPrice: 1_000_000,
  bidStep: 100_000,
  durationMinutes: 60,
};

interface Seed {
  title: string;
  category?: string;
  startPrice?: number;
  step?: number;
  status?: "running" | "pending_review" | "rejected";
  endInMinutes?: number;
  highest?: number;
  bids?: number;
  highestBidderId?: number;
}

describe.skipIf(!url)("catalog API", () => {
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createApp>;
  const categoryIds = new Map<string, number>();

  const config = loadConfig({
    CLIENT_ORIGIN: "http://localhost:5173",
    DATABASE_URL: url ?? "postgres://unused",
    LOG_LEVEL: "silent",
  });

  const makeApp = (moderator: ContentModerator = createRuleBasedModerator()) =>
    createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      auctions: createAuctionsService(createAuctionsRepository(db), {
        moderator,
        imageModerator: approveAllImages,
        now: () => NOW,
      }),
      categories: createCategoriesService(createCategoriesRepository(db)),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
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

  const signInAdmin = async () => {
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

  const seed = async (sellerId: number, s: Seed): Promise<number> => {
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";
    const status = s.status ?? "running";
    const values: Insertable<AuctionsTable> = {
      seller_id: sellerId,
      category_id: categoryIds.get(s.category ?? "electronics")!,
      title: s.title,
      description,
      search_text: normalizeText(`${s.title} ${description}`),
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

  const titles = (res: request.Response): string[] =>
    res.body.items.map((item: { title: string }) => item.title);

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
    const categories = await db
      .selectFrom("categories")
      .select(["id", "slug"])
      .execute();
    for (const category of categories)
      categoryIds.set(category.slug, category.id);
    app = makeApp();
  });

  beforeEach(async () => {
    await sql`truncate table bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("GET /categories", () => {
    it("lists the category tree", async () => {
      const res = await request(app).get("/api/v1/categories");
      expect(res.status).toBe(200);
      const slugs = res.body.categories.map((c: { slug: string }) => c.slug);
      expect(slugs).toEqual(
        expect.arrayContaining([
          "electronics",
          "collectibles",
          "decor",
          "art",
          "cars",
          "watches",
          "phones",
        ]),
      );
    });
  });

  describe("POST /auctions", () => {
    it("publishes a clean auction at once with a server-computed end time", async () => {
      const { agent } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const res = await agent.post("/api/v1/auctions").send(goodAuction);
      expect(res.status).toBe(201);
      expect(res.body.auction).toMatchObject({
        title: goodAuction.title,
        category: "watches",
        categoryName: "ساعت مچی و جیبی",
        status: "running",
        startPrice: 1_000_000,
        currentPrice: 1_000_000,
        bidCount: 0,
        image: null,
      });
      expect(res.body.auction.endAt).toBe(minutes(60).toISOString());
    });

    it("rejects an auction with prohibited content and shows the reason", async () => {
      const { agent } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const res = await agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, title: "فروش اسلحه کلت قدیمی" });
      expect(res.status).toBe(201);
      expect(res.body.auction.status).toBe("rejected");
      expect(res.body.auction.endAt).toBeNull();

      const mine = await agent.get("/api/v1/seller/auctions");
      expect(mine.body.items[0].reviewReason).toContain("سلاح");
    });

    it("sends a doubtful auction to the administrator queue", async () => {
      const { agent } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const res = await agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, title: "شمشیر تزئینی عتیقه" });
      expect(res.body.auction.status).toBe("pending_review");
      expect(res.body.auction.endAt).toBeNull();
    });

    it("falls back to review when the moderator fails", async () => {
      const broken: ContentModerator = {
        check: async () => {
          throw new Error("provider down");
        },
      };
      const failingApp = makeApp(broken);
      const agent = request.agent(failingApp);
      await agent.post("/api/v1/auth/register").send({
        name: "فروشنده نمونه",
        email: "s@example.com",
        password: "password-123",
        role: "seller",
      });
      const res = await agent.post("/api/v1/auctions").send(goodAuction);
      expect(res.status).toBe(201);
      expect(res.body.auction.status).toBe("pending_review");
    });

    it("requires a seller", async () => {
      const guest = await request(app)
        .post("/api/v1/auctions")
        .send(goodAuction);
      expect(guest.status).toBe(401);

      const { agent } = await signUp(
        "buyer",
        "خریدار نمونه",
        "buyer@example.com",
      );
      const buyer = await agent.post("/api/v1/auctions").send(goodAuction);
      expect(buyer.status).toBe(403);
    });

    it("validates the fields and the category", async () => {
      const { agent } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const invalid = await agent.post("/api/v1/auctions").send({
        ...goodAuction,
        title: "ab",
        startPrice: 10,
        durationMinutes: 45,
      });
      expect(invalid.status).toBe(422);
      expect(invalid.body.fields).toHaveProperty("title");
      expect(invalid.body.fields).toHaveProperty("startPrice");
      expect(invalid.body.fields).toHaveProperty("durationMinutes");

      const unknown = await agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, category: "nope" });
      expect(unknown.status).toBe(422);
      expect(unknown.body.fields).toHaveProperty("category");
    });
  });

  describe("GET /auctions", () => {
    const prepare = async () => {
      const { id } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      await seed(id, {
        title: "گوشی هوشمند پرچمدار",
        category: "electronics",
        startPrice: 5_000_000,
        highest: 6_000_000,
        bids: 3,
        endInMinutes: 30,
      });
      await seed(id, {
        title: "ساعت مچی کلاسیک",
        category: "collectibles",
        endInMinutes: 300,
      });
      await seed(id, {
        title: "فرش دستباف کاشان",
        category: "decor",
        startPrice: 3_000_000,
        highest: 3_500_000,
        bids: 1,
        endInMinutes: -10,
      });
      await seed(id, {
        title: "تابلوی نقاشی",
        category: "art",
        status: "pending_review",
      });
      await seed(id, { title: "کالای ردشده", status: "rejected" });
      return id;
    };

    it("lists only published auctions, soonest end first", async () => {
      await prepare();
      const res = await request(app).get("/api/v1/auctions");
      expect(res.status).toBe(200);
      expect(titles(res)).toEqual([
        "فرش دستباف کاشان",
        "گوشی هوشمند پرچمدار",
        "ساعت مچی کلاسیک",
      ]);
      expect(res.body.total).toBe(3);
    });

    it("returns summaries without description or bids", async () => {
      await prepare();
      const res = await request(app).get("/api/v1/auctions?sort=priceDesc");
      expect(res.body.items[0]).toMatchObject({
        currentPrice: 6_000_000,
        bidCount: 3,
        category: "electronics",
        image: null,
      });
      expect(res.body.items[0]).not.toHaveProperty("description");
      expect(res.body.items[0]).not.toHaveProperty("bids");
    });

    it("filters by status", async () => {
      await prepare();
      expect(
        titles(await request(app).get("/api/v1/auctions?status=running")),
      ).toEqual(["گوشی هوشمند پرچمدار", "ساعت مچی کلاسیک"]);
      expect(
        titles(await request(app).get("/api/v1/auctions?status=ended")),
      ).toEqual(["فرش دستباف کاشان"]);
    });

    it("filters by category", async () => {
      await prepare();
      expect(
        titles(
          await request(app).get("/api/v1/auctions?category=collectibles"),
        ),
      ).toEqual(["ساعت مچی کلاسیک"]);
    });

    it("searches every word and understands Arabic letter variants", async () => {
      await prepare();
      const word = encodeURIComponent("ساعت");
      expect(
        titles(await request(app).get(`/api/v1/auctions?q=${word}`)),
      ).toEqual(["ساعت مچی کلاسیک"]);
      const two = encodeURIComponent("گوشی پرچمدار");
      expect(
        titles(await request(app).get(`/api/v1/auctions?q=${two}`)),
      ).toEqual(["گوشی هوشمند پرچمدار"]);
      const arabic = encodeURIComponent("كاشان");
      expect(
        titles(await request(app).get(`/api/v1/auctions?q=${arabic}`)),
      ).toEqual(["فرش دستباف کاشان"]);
    });

    it("sorts by price and by bid count", async () => {
      await prepare();
      expect(
        titles(await request(app).get("/api/v1/auctions?sort=priceDesc")),
      ).toEqual(["گوشی هوشمند پرچمدار", "فرش دستباف کاشان", "ساعت مچی کلاسیک"]);
      expect(
        titles(await request(app).get("/api/v1/auctions?sort=priceAsc")),
      ).toEqual(["ساعت مچی کلاسیک", "فرش دستباف کاشان", "گوشی هوشمند پرچمدار"]);
      expect(
        titles(await request(app).get("/api/v1/auctions?sort=bids")),
      ).toEqual(["گوشی هوشمند پرچمدار", "فرش دستباف کاشان", "ساعت مچی کلاسیک"]);
    });

    it("paginates", async () => {
      await prepare();
      const res = await request(app).get("/api/v1/auctions?pageSize=2&page=2");
      expect(res.body.items).toHaveLength(1);
      expect(res.body).toMatchObject({ page: 2, pageSize: 2, total: 3 });
    });

    it("rejects invalid query parameters", async () => {
      const res = await request(app).get("/api/v1/auctions?sort=random");
      expect(res.status).toBe(422);
    });
  });
  describe("GET /auctions/:id", () => {
    it("shows masked bidders, the minimum next bid and the viewer's own bids", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const ali = await signUp("buyer", "علی رضایی", "ali@example.com");
      const maryam = await signUp("buyer", "مریم احمدی", "maryam@example.com");
      const id = await seed(seller.id, {
        title: "گوشی هوشمند پرچمدار",
        startPrice: 5_000_000,
        step: 100_000,
        highest: 6_000_000,
        highestBidderId: maryam.id,
        bids: 2,
      });
      await db
        .insertInto("bids")
        .values([
          {
            auction_id: id,
            user_id: ali.id,
            amount: 5_100_000,
            created_at: minutes(-30),
          },
          {
            auction_id: id,
            user_id: maryam.id,
            amount: 6_000_000,
            created_at: minutes(-10),
          },
        ])
        .execute();

      const guest = await request(app).get(`/api/v1/auctions/${id}`);
      expect(guest.status).toBe(200);
      expect(guest.body.auction.minNextBid).toBe(6_100_000);
      expect(guest.body.auction.description).toBeTruthy();
      expect(
        guest.body.auction.bids.map((b: { user: string }) => b.user),
      ).toEqual(["م***ی", "ع***ی"]);
      expect(
        guest.body.auction.bids.every(
          (b: { mine: boolean }) => b.mine === false,
        ),
      ).toBe(true);
      expect(JSON.stringify(guest.body)).not.toContain("example.com");

      const asAli = await ali.agent.get(`/api/v1/auctions/${id}`);
      expect(
        asAli.body.auction.bids.map((b: { mine: boolean }) => b.mine),
      ).toEqual([false, true]);
    });

    it("uses the start price as the minimum when there are no bids", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, {
        title: "ساعت مچی کلاسیک",
        startPrice: 1_000_000,
      });
      const res = await request(app).get(`/api/v1/auctions/${id}`);
      expect(res.body.auction.minNextBid).toBe(1_000_000);
      expect(res.body.auction.bids).toEqual([]);
    });

    it("hides unpublished auctions from everyone except the owner and administrators", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const other = await signUp("seller", "فروشنده دیگر", "other@example.com");
      const admin = await signInAdmin();
      const id = await seed(seller.id, {
        title: "شمشیر تزئینی",
        status: "pending_review",
      });

      expect((await request(app).get(`/api/v1/auctions/${id}`)).status).toBe(
        404,
      );
      expect((await other.agent.get(`/api/v1/auctions/${id}`)).status).toBe(
        404,
      );
      expect((await seller.agent.get(`/api/v1/auctions/${id}`)).status).toBe(
        200,
      );
      expect((await admin.get(`/api/v1/auctions/${id}`)).status).toBe(200);
    });

    it("answers 404 for unknown or malformed ids", async () => {
      expect((await request(app).get("/api/v1/auctions/9999")).status).toBe(
        404,
      );
      const bad = await request(app).get("/api/v1/auctions/abc");
      expect(bad.status).toBe(404);
      expect(bad.body.code).toBe("AUCTION_NOT_FOUND");
    });
  });

  describe("PUT /auctions/:id (edit and resubmit)", () => {
    const createRejectedAuction = async (
      agent: ReturnType<typeof request.agent>,
    ) => {
      const created = await agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, title: "فروش اسلحه کلت قدیمی" });

      expect(created.status).toBe(201);
      expect(created.body.auction.status).toBe("rejected");

      return created.body.auction.id as number;
    };

    it("resubmits a clean rejected auction and publishes it with a new end time", async () => {
      const { agent } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await createRejectedAuction(agent);

      const res = await agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        startPrice: 2_000_000,
      });

      expect(res.status).toBe(200);
      expect(res.body.auction).toMatchObject({
        id,
        title: goodAuction.title,
        status: "running",
        startPrice: 2_000_000,
        currentPrice: 2_000_000,
        minNextBid: 2_000_000,
      });
      expect(res.body.auction.endAt).toBe(minutes(60).toISOString());
    });

    it("keeps an auction rejected when its edited content is still prohibited", async () => {
      const { agent } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await createRejectedAuction(agent);

      const res = await agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        title: "فروش اسلحه کلت قدیمی",
      });

      expect(res.status).toBe(200);
      expect(res.body.auction.status).toBe("rejected");
      expect(res.body.auction.endAt).toBeNull();

      const mine = await agent.get("/api/v1/seller/auctions");
      const edited = mine.body.items.find(
        (item: { id: number }) => item.id === id,
      );
      expect(edited.reviewReason).toContain("سلاح");
    });

    it("sends doubtful edited content to administrator review", async () => {
      const { agent } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await createRejectedAuction(agent);

      const res = await agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        title: "شمشیر تزئینی عتیقه",
      });

      expect(res.status).toBe(200);
      expect(res.body.auction.status).toBe("pending_review");
      expect(res.body.auction.endAt).toBeNull();
    });

    it("does not edit an auction that waits for review or has ended", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const pending = await seed(seller.id, {
        title: "در انتظار",
        status: "pending_review",
      });
      const ended = await seed(seller.id, {
        title: "تمام‌شده",
        endInMinutes: -5,
      });

      for (const id of [pending, ended]) {
        const res = await seller.agent
          .put(`/api/v1/auctions/${id}`)
          .send(goodAuction);
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("INVALID_STATE");
      }

      const owner = await signUp(
        "seller",
        "فروشنده نمونه",
        "owner@example.com",
      );
      const id = await createRejectedAuction(owner.agent);
      expect(
        (await owner.agent.put(`/api/v1/auctions/${id}`).send(goodAuction))
          .status,
      ).toBe(200);
    });

    it("allows only the owning seller to edit a rejected auction", async () => {
      const owner = await signUp("seller", "فروشنده اصلی", "owner@example.com");
      const other = await signUp("seller", "فروشنده دیگر", "other@example.com");
      const buyer = await signUp("buyer", "خریدار نمونه", "buyer@example.com");
      const id = await createRejectedAuction(owner.agent);

      const otherSeller = await other.agent
        .put(`/api/v1/auctions/${id}`)
        .send(goodAuction);
      expect(otherSeller.status).toBe(404);

      const unknown = await owner.agent
        .put("/api/v1/auctions/999999")
        .send(goodAuction);
      expect(unknown.status).toBe(404);

      const buyerRes = await buyer.agent
        .put(`/api/v1/auctions/${id}`)
        .send(goodAuction);
      expect(buyerRes.status).toBe(403);

      const guest = await request(app)
        .put(`/api/v1/auctions/${id}`)
        .send(goodAuction);
      expect(guest.status).toBe(401);
    });

    it("validates edited fields and categories and preserves existing images", async () => {
      const { agent } = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await createRejectedAuction(agent);

      const signature = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      const image = Buffer.concat([signature, Buffer.alloc(64, 1)]);

      const uploaded = await agent
        .post(`/api/v1/auctions/${id}/images`)
        .set("Content-Type", "image/png")
        .send(image);
      expect(uploaded.status).toBe(201);

      const invalid = await agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        title: "ab",
        startPrice: 10,
      });

      expect(invalid.status).toBe(422);
      expect(invalid.body.fields).toHaveProperty("title");
      expect(invalid.body.fields).toHaveProperty("startPrice");

      const rootCategory = await agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        category: "electronics",
      });

      expect(rootCategory.status).toBe(422);
      expect(rootCategory.body.fields).toHaveProperty("category");

      const valid = await agent.put(`/api/v1/auctions/${id}`).send(goodAuction);

      expect(valid.status).toBe(200);
      expect(valid.body.auction.status).toBe("running");

      const detail = await agent.get(`/api/v1/auctions/${id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.auction.images).toHaveLength(1);
      expect(detail.body.auction.image).toBe(`/api/v1/auctions/${id}/images/1`);
    });
  });

  describe("PUT /auctions/:id on a running auction", () => {
    const base = {
      title: goodAuction.title,
      category: "watches",
      startPrice: 1_000_000,
      step: 100_000,
    };

    it("changes everything but the schedule before the first bid and marks the edit", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, base);
      const res = await seller.agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        title: "ساعت مچی ویرایش‌شده",
        category: "phones",
        startPrice: 2_000_000,
        bidStep: 200_000,
        durationMinutes: 10080,
      });
      expect(res.status).toBe(200);
      expect(res.body.auction).toMatchObject({
        title: "ساعت مچی ویرایش‌شده",
        category: "phones",
        startPrice: 2_000_000,
        bidStep: 200_000,
        status: "running",
        endAt: minutes(60).toISOString(),
      });
      const detail = await request(app).get(`/api/v1/auctions/${id}`);
      expect(detail.body.auction).toMatchObject({
        minNextBid: 2_000_000,
        editedAt: NOW.toISOString(),
      });
    });

    it("does nothing and keeps the auction unmarked when nothing changed", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, base);
      const current = (await request(app).get(`/api/v1/auctions/${id}`)).body
        .auction;
      const res = await seller.agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        description: current.description,
      });
      expect(res.status).toBe(200);
      expect(
        (await request(app).get(`/api/v1/auctions/${id}`)).body.auction
          .editedAt,
      ).toBeNull();
    });

    it("lets only the description change once there is a bid", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const buyer = await signUp("buyer", "خریدار نمونه", "buyer@example.com");
      const id = await seed(seller.id, {
        ...base,
        highest: 1_100_000,
        highestBidderId: buyer.id,
        bids: 1,
      });

      const description = await seller.agent
        .put(`/api/v1/auctions/${id}`)
        .send({
          ...goodAuction,
          description: "توضیح تازه‌ی کالا که به اندازه‌ی کافی بلند است.",
        });
      expect(description.status).toBe(200);

      for (const change of [
        { title: "عنوان تازه برای کالا" },
        { category: "phones" },
        { startPrice: 2_000_000 },
        { bidStep: 200_000 },
      ]) {
        const res = await seller.agent
          .put(`/api/v1/auctions/${id}`)
          .send({ ...goodAuction, ...change });
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("EDIT_LOCKED");
      }
    });

    it("refuses a text that breaks the rules or needs a review, and keeps the old version", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, base);

      const bad = await seller.agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        title: "فروش اسلحه کلت قدیمی",
      });
      expect(bad.status).toBe(422);
      expect(bad.body.code).toBe("CONTENT_REJECTED");
      expect(bad.body.message).toContain("سلاح");

      const doubtful = await seller.agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        title: "شمشیر تزئینی عتیقه",
      });
      expect(doubtful.status).toBe(422);
      expect(doubtful.body.code).toBe("CONTENT_NEEDS_REVIEW");

      const detail = (await request(app).get(`/api/v1/auctions/${id}`)).body
        .auction;
      expect(detail).toMatchObject({
        title: goodAuction.title,
        status: "running",
        editedAt: null,
      });
    });

    it("refuses a root category and keeps the schedule", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, base);
      const res = await seller.agent.put(`/api/v1/auctions/${id}`).send({
        ...goodAuction,
        category: "electronics",
      });
      expect(res.status).toBe(422);
      expect(res.body.fields).toHaveProperty("category");
    });

    it("does not edit a hidden or ended auction", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const hidden = await seed(seller.id, base);
      await db
        .updateTable("auctions")
        .set({ hidden_at: NOW })
        .where("id", "=", hidden)
        .execute();

      expect(
        (await seller.agent.put(`/api/v1/auctions/${hidden}`).send(goodAuction))
          .status,
      ).toBe(409);
    });
  });
  describe("auction images", () => {
    const SIGNATURE = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    const pngWith = (marker: number) =>
      Buffer.concat([SIGNATURE, Buffer.alloc(64, marker)]);
    type Agent = ReturnType<typeof request.agent>;
    const upload = (
      agent: Agent,
      id: number,
      data: Buffer,
      type = "image/png",
    ) =>
      agent
        .post(`/api/v1/auctions/${id}/images`)
        .set("Content-Type", type)
        .send(data);

    const setup = async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, { title: "ساعت مچی کلاسیک" });
      return { seller, id };
    };

    it("stores several images in order and serves each one", async () => {
      const { seller, id } = await setup();
      for (const [index, marker] of [1, 2, 3].entries()) {
        const res = await upload(seller.agent, id, pngWith(marker));
        expect(res.status).toBe(201);
        expect(res.body.status).toBe("approved");
        expect(res.body.position).toBe(index + 1);
      }

      const detail = await request(app).get(`/api/v1/auctions/${id}`);
      expect(detail.body.auction.images).toEqual(
        [1, 2, 3].map((n) => `/api/v1/auctions/${id}/images/${n}`),
      );
      expect(detail.body.auction.image).toBe(`/api/v1/auctions/${id}/images/1`);

      const second = await request(app).get(`/api/v1/auctions/${id}/images/2`);
      expect(second.status).toBe(200);
      expect(second.headers["content-type"]).toContain("image/png");
      expect(
        Buffer.isBuffer(second.body) && second.body.equals(pngWith(2)),
      ).toBe(true);
    });

    it("uses the first image as the cover in lists", async () => {
      const { seller, id } = await setup();
      await upload(seller.agent, id, pngWith(1));
      await upload(seller.agent, id, pngWith(2));
      const list = await request(app).get("/api/v1/auctions");
      expect(list.body.items[0].image).toBe(`/api/v1/auctions/${id}/images/1`);
    });

    it("has no images and no cover until something is uploaded", async () => {
      const { id } = await setup();
      const detail = await request(app).get(`/api/v1/auctions/${id}`);
      expect(detail.body.auction.images).toEqual([]);
      expect(detail.body.auction.image).toBeNull();
      expect(
        (await request(app).get(`/api/v1/auctions/${id}/images/1`)).status,
      ).toBe(404);
    });

    it("accepts at most six images", async () => {
      const { seller, id } = await setup();
      for (let n = 1; n <= 6; n += 1) {
        expect((await upload(seller.agent, id, pngWith(n))).status).toBe(201);
      }
      const seventh = await upload(seller.agent, id, pngWith(7));
      expect(seventh.status).toBe(409);
      expect(seventh.body.code).toBe("TOO_MANY_IMAGES");
    });

    it("rejects files that are not images, whatever their declared type, and oversized images", async () => {
      const { seller, id } = await setup();
      const fake = await upload(seller.agent, id, Buffer.from("not an image"));
      expect(fake.status).toBe(415);
      expect(fake.body.code).toBe("INVALID_IMAGE");
      expect(
        (await upload(seller.agent, id, Buffer.from("hello"), "text/plain"))
          .status,
      ).toBe(415);
      expect(
        (
          await upload(
            seller.agent,
            id,
            Buffer.concat([pngWith(1), Buffer.alloc(400_000)]),
          )
        ).status,
      ).toBe(413);
    });

    it("lets only the owner add and remove images", async () => {
      const { seller, id } = await setup();
      const other = await signUp("seller", "فروشنده دیگر", "other@example.com");
      const buyer = await signUp("buyer", "خریدار نمونه", "buyer@example.com");
      await upload(seller.agent, id, pngWith(1));

      expect((await upload(other.agent, id, pngWith(2))).status).toBe(404);
      expect(
        (await other.agent.delete(`/api/v1/auctions/${id}/images/1`)).status,
      ).toBe(404);
      expect((await upload(buyer.agent, id, pngWith(2))).status).toBe(403);
      expect((await upload(request.agent(app), id, pngWith(2))).status).toBe(
        401,
      );
    });

    it("deletes an image and renumbers the others", async () => {
      const { seller, id } = await setup();
      for (const marker of [1, 2, 3]) {
        await upload(seller.agent, id, pngWith(marker));
      }

      expect(
        (await seller.agent.delete(`/api/v1/auctions/${id}/images/2`)).status,
      ).toBe(204);
      const detail = await request(app).get(`/api/v1/auctions/${id}`);
      expect(detail.body.auction.images).toHaveLength(2);

      const moved = await request(app).get(`/api/v1/auctions/${id}/images/2`);
      expect(Buffer.isBuffer(moved.body) && moved.body.equals(pngWith(3))).toBe(
        true,
      );
      expect(
        (await request(app).get(`/api/v1/auctions/${id}/images/3`)).status,
      ).toBe(404);
      expect(
        (await seller.agent.delete(`/api/v1/auctions/${id}/images/3`)).status,
      ).toBe(404);
    });

    it("clears the cover when the last image is deleted", async () => {
      const { seller, id } = await setup();
      await upload(seller.agent, id, pngWith(1));
      await seller.agent.delete(`/api/v1/auctions/${id}/images/1`);
      const detail = await request(app).get(`/api/v1/auctions/${id}`);
      expect(detail.body.auction.image).toBeNull();
      expect(detail.body.auction.images).toEqual([]);
    });

    it("hides the images of an unpublished auction from the public", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const admin = await signInAdmin();
      const id = await seed(seller.id, {
        title: "شمشیر تزئینی",
        status: "pending_review",
      });
      await upload(seller.agent, id, pngWith(1));

      expect(
        (await request(app).get(`/api/v1/auctions/${id}/images/1`)).status,
      ).toBe(404);
      expect(
        (await seller.agent.get(`/api/v1/auctions/${id}/images/1`)).status,
      ).toBe(200);
      expect((await admin.get(`/api/v1/auctions/${id}/images/1`)).status).toBe(
        200,
      );
    });
  });

  describe("DELETE /auctions/:id", () => {
    it("deletes an auction without bids", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, { title: "ساعت مچی کلاسیک" });
      expect((await seller.agent.delete(`/api/v1/auctions/${id}`)).status).toBe(
        204,
      );
      expect((await request(app).get(`/api/v1/auctions/${id}`)).status).toBe(
        404,
      );
    });

    it("refuses to delete an auction that has bids", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, {
        title: "ساعت مچی کلاسیک",
        highest: 1_100_000,
        bids: 1,
      });
      const res = await seller.agent.delete(`/api/v1/auctions/${id}`);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("AUCTION_HAS_BIDS");
    });

    it("hides other sellers' auctions and rejects buyers", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const other = await signUp("seller", "فروشنده دیگر", "other@example.com");
      const buyer = await signUp("buyer", "خریدار نمونه", "buyer@example.com");
      const id = await seed(seller.id, { title: "ساعت مچی کلاسیک" });
      expect((await other.agent.delete(`/api/v1/auctions/${id}`)).status).toBe(
        404,
      );
      expect((await buyer.agent.delete(`/api/v1/auctions/${id}`)).status).toBe(
        403,
      );
      expect((await request(app).delete(`/api/v1/auctions/${id}`)).status).toBe(
        401,
      );
    });
  });

  describe("GET /seller/auctions", () => {
    it("lists the seller's own auctions in every status", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const other = await signUp("seller", "فروشنده دیگر", "other@example.com");
      await seed(seller.id, { title: "ساعت مچی کلاسیک" });
      await seed(seller.id, {
        title: "شمشیر تزئینی",
        status: "pending_review",
      });
      await seed(other.id, { title: "کالای فروشنده دیگر" });

      const res = await seller.agent.get("/api/v1/seller/auctions");
      expect(res.status).toBe(200);
      expect(
        res.body.items.map((i: { title: string }) => i.title).sort(),
      ).toEqual(["ساعت مچی کلاسیک", "شمشیر تزئینی"].sort());
    });

    it("is for sellers only", async () => {
      const buyer = await signUp("buyer", "خریدار نمونه", "buyer@example.com");
      expect((await buyer.agent.get("/api/v1/seller/auctions")).status).toBe(
        403,
      );
      expect((await request(app).get("/api/v1/seller/auctions")).status).toBe(
        401,
      );
    });
  });

  describe("administrator review", () => {
    const submitDoubtful = async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const res = await seller.agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, title: "شمشیر تزئینی عتیقه" });
      return { seller, id: res.body.auction.id as number };
    };

    it("lists pending auctions for administrators only", async () => {
      await submitDoubtful();
      const admin = await signInAdmin();

      const res = await admin.get("/api/v1/admin/auctions/pending");
      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({
        title: "شمشیر تزئینی عتیقه",
        sellerName: "فروشنده نمونه",
      });

      const buyer = await signUp("buyer", "خریدار نمونه", "buyer@example.com");
      expect(
        (await buyer.agent.get("/api/v1/admin/auctions/pending")).status,
      ).toBe(403);
      expect(
        (await request(app).get("/api/v1/admin/auctions/pending")).status,
      ).toBe(401);
    });

    it("publishes an approved auction with an end time counted from the approval", async () => {
      const { id } = await submitDoubtful();
      const admin = await signInAdmin();
      const res = await admin
        .post(`/api/v1/admin/auctions/${id}/decision`)
        .send({ decision: "approve" });
      expect(res.status).toBe(200);
      expect(res.body.auction.status).toBe("running");
      expect(res.body.auction.endAt).toBe(minutes(60).toISOString());
      expect((await request(app).get(`/api/v1/auctions/${id}`)).status).toBe(
        200,
      );
    });

    it("needs a reason to reject and shows it to the seller", async () => {
      const { seller, id } = await submitDoubtful();
      const admin = await signInAdmin();

      const missing = await admin
        .post(`/api/v1/admin/auctions/${id}/decision`)
        .send({ decision: "reject" });
      expect(missing.status).toBe(422);
      expect(missing.body.fields).toHaveProperty("reason");

      const done = await admin
        .post(`/api/v1/admin/auctions/${id}/decision`)
        .send({ decision: "reject", reason: "مغایر با قوانین سایت" });
      expect(done.body.auction.status).toBe("rejected");

      const mine = await seller.agent.get("/api/v1/seller/auctions");
      expect(mine.body.items[0].reviewReason).toBe("مغایر با قوانین سایت");
    });

    it("lets an administrator override an automatic rejection", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const created = await seller.agent
        .post("/api/v1/auctions")
        .send({ ...goodAuction, title: "فروش اسلحه کلت قدیمی" });
      expect(created.body.auction.status).toBe("rejected");

      const admin = await signInAdmin();
      const res = await admin
        .post(`/api/v1/admin/auctions/${created.body.auction.id}/decision`)
        .send({ decision: "approve" });
      expect(res.body.auction.status).toBe("running");
    });

    it("does not decide on an auction that is already running", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );
      const id = await seed(seller.id, { title: "ساعت مچی کلاسیک" });
      const admin = await signInAdmin();
      const res = await admin
        .post(`/api/v1/admin/auctions/${id}/decision`)
        .send({ decision: "approve" });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("INVALID_STATE");
    });
  });
});
