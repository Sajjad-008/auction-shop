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
import { createLayeredImageModerator } from "../moderation/imageModerator.js";
import type { ImageModerator } from "../moderation/imageModerator.js";
import { createRuleBasedModerator } from "../moderation/moderator.js";
import { normalizeText } from "../moderation/normalize.js";
import { createNotifier } from "../notifications/notifier.js";
import { createNotificationsRepository } from "../notifications/repository.js";
import { createImageReviewRepository } from "./repository.js";
import { createImageReviewService } from "./service.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the image review tests are skipped.",
  );
}

const NOW = new Date("2026-12-24T12:00:00.000Z");
const cheap = { N: 1024, r: 8, p: 1 };
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = (marker: number) =>
  Buffer.concat([SIGNATURE, Buffer.alloc(64, marker)]);

type Agent = ReturnType<typeof request.agent>;

const aiSays = (
  outcome: "approved" | "rejected" | "needs_review",
): ImageModerator => ({
  check: async () => ({
    outcome,
    reason: outcome === "approved" ? null : "محتوای نامناسب",
  }),
});

const aiBroken: ImageModerator = {
  check: async () => {
    throw new Error("provider down");
  },
};

describe.skipIf(!url)("image review", () => {
  let db: ReturnType<typeof createDb>;
  let reviewRepo: ReturnType<typeof createImageReviewRepository>;
  let app: ReturnType<typeof createApp>;
  let categoryId: number;

  const config = loadConfig({
    CLIENT_ORIGIN: "http://localhost:5173",
    DATABASE_URL: url ?? "postgres://unused",
    LOG_LEVEL: "silent",
  });

  const useModerator = (
    ai?: ImageModerator,
    fallback: "review" | "approve" = "review",
  ) => {
    const notifier = createNotifier(createNotificationsRepository(db));
    const auditor = createAuditor(createAuditRepository(db));

    app = createApp({
      config,
      logger: createLogger("silent"),
      checkDb: () => pingDb(db),
      identity: createIdentityService(createIdentityRepository(db), {
        passwordParams: cheap,
      }),
      auctions: createAuctionsService(createAuctionsRepository(db), {
        moderator: createRuleBasedModerator(),
        imageModerator: createLayeredImageModerator({
          isBlocked: (hash) => reviewRepo.isBlocked(hash),
          ai,
          fallback,
        }),
        notifier,
        auditor,
        now: () => NOW,
      }),
      imageReview: createImageReviewService(reviewRepo, {
        notifier,
        auditor,
        now: () => NOW,
      }),
      authRateLimit: { windowMs: 60_000, limit: 1000 },
    });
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

  const seedAuction = async (
    sellerId: number,
    title = "ساعت مچی کلاسیک",
  ): Promise<number> => {
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";

    return (
      await db
        .insertInto("auctions")
        .values({
          seller_id: sellerId,
          category_id: categoryId,
          title,
          description,
          search_text: normalizeText(`${title} ${description}`),
          start_price: 1_000_000,
          bid_step: 100_000,
          duration_minutes: 60,
          status: "running",
          published_at: NOW,
          end_at: new Date(NOW.getTime() + 3_600_000),
        })
        .returning("id")
        .executeTakeFirstOrThrow()
    ).id;
  };

  const upload = (agent: Agent, id: number, data: Buffer) =>
    agent
      .post(`/api/v1/auctions/${id}/images`)
      .set("Content-Type", "image/png")
      .send(data);

  const detail = async (agent: Agent, id: number) =>
    (await agent.get(`/api/v1/auctions/${id}`)).body.auction;

  const queue = async (admin: Agent, status = "pending") =>
    (await admin.get(`/api/v1/admin/images?status=${status}`)).body.items as {
      id: number;
      auctionId: number;
      status: string;
    }[];

  const decide = (admin: Agent, id: number, body: object) =>
    admin.post(`/api/v1/admin/images/${id}/decision`).send(body);

  const notices = (userId: number) =>
    db
      .selectFrom("notifications")
      .select(["type", "text"])
      .where("user_id", "=", userId)
      .orderBy("id")
      .execute();

  beforeAll(async () => {
    db = createDb(url!);

    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;

    categoryId = (
      await db
        .selectFrom("categories")
        .select("id")
        .where("slug", "=", "watches")
        .executeTakeFirstOrThrow()
    ).id;

    reviewRepo = createImageReviewRepository(db);
  });

  beforeEach(async () => {
    await sql`truncate table audit_log, bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );

    useModerator();
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe("visibility", () => {
    it("keeps an uploaded image hidden from the public until an administrator approves it", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const id = await seedAuction(seller.id);
      const res = await upload(seller.agent, id, png(1));

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ position: 1, status: "pending" });

      const owner = await detail(seller.agent, id);
      expect(owner.images).toEqual([`/api/v1/auctions/${id}/images/1`]);
      expect(owner.imageStatuses).toEqual(["pending"]);
      expect(owner.image).toBeNull();

      const visitor = await detail(request.agent(app), id);
      expect(visitor.images).toEqual([]);
      expect(visitor.image).toBeNull();

      expect(
        (await request(app).get(`/api/v1/auctions/${id}/images/1`)).status,
      ).toBe(404);

      expect(
        (await seller.agent.get(`/api/v1/auctions/${id}/images/1`)).status,
      ).toBe(200);

      const admin = await signInAdmin();

      await expect(
        admin.get(`/api/v1/auctions/${id}/images/1`).then((r) => r.status),
      ).resolves.toBe(200);
    });

    it("shows an approved image publicly and uses the first approved one as the cover", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const admin = await signInAdmin();
      const id = await seedAuction(seller.id);

      await upload(seller.agent, id, png(1));
      await upload(seller.agent, id, png(2));

      const items = await queue(admin);
      expect(items).toHaveLength(2);

      const target = items[0].id < items[1].id ? items[1] : items[0];

      const approved = await decide(admin, target.id, {
        decision: "approve",
      });

      expect(approved.status).toBe(200);
      expect(approved.body.image.status).toBe("approved");

      const visitor = await detail(request.agent(app), id);

      expect(visitor.images).toEqual([`/api/v1/auctions/${id}/images/2`]);
      expect(visitor.image).toBe(`/api/v1/auctions/${id}/images/2`);

      expect(
        (await request(app).get(`/api/v1/auctions/${id}/images/2`)).status,
      ).toBe(200);

      expect(
        (await request(app).get(`/api/v1/auctions/${id}/images/1`)).status,
      ).toBe(404);
    });
  });

  describe("automatic decisions", () => {
    it("publishes at once when the AI approves", async () => {
      useModerator(aiSays("approved"));

      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const id = await seedAuction(seller.id);

      expect((await upload(seller.agent, id, png(1))).body.status).toBe(
        "approved",
      );

      expect((await detail(request.agent(app), id)).images).toHaveLength(1);
    });

    it("hides the image, tells the seller and lists it for the administrator when the AI rejects it", async () => {
      useModerator(aiSays("rejected"));

      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const admin = await signInAdmin();
      const id = await seedAuction(seller.id);

      expect((await upload(seller.agent, id, png(1))).body.status).toBe(
        "rejected",
      );

      expect((await detail(request.agent(app), id)).images).toEqual([]);
      expect((await notices(seller.id))[0].text).toContain("تصویر");
      expect(await queue(admin, "rejected")).toHaveLength(1);
      expect(await queue(admin, "pending")).toHaveLength(0);
    });

    it("waits for the administrator when the AI is unsure or fails, even if unverified images would be approved", async () => {
      for (const ai of [aiSays("needs_review"), aiBroken]) {
        useModerator(ai, "approve");

        const seller = await signUp(
          "seller",
          "فروشنده نمونه",
          `seller${Math.random()}@example.com`,
        );

        const id = await seedAuction(seller.id);

        expect((await upload(seller.agent, id, png(1))).body.status).toBe(
          "pending",
        );
      }
    });

    it("approves unverified images only when the fallback says so", async () => {
      useModerator(undefined, "approve");

      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const id = await seedAuction(seller.id);

      expect((await upload(seller.agent, id, png(1))).body.status).toBe(
        "approved",
      );
    });
  });

  describe("administrator decisions and the blocklist", () => {
    it("rejects an image with a reason, tells the seller and records it", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const admin = await signInAdmin();
      const id = await seedAuction(seller.id);

      await upload(seller.agent, id, png(1));

      const [item] = await queue(admin);

      const res = await decide(admin, item.id, {
        decision: "reject",
        reason: "نمایش سلاح در تصویر",
      });

      expect(res.status).toBe(200);

      expect(res.body.image).toMatchObject({
        status: "rejected",
        reason: "نمایش سلاح در تصویر",
      });

      expect((await notices(seller.id))[0].text).toContain(
        "نمایش سلاح در تصویر",
      );

      const audit = await db
        .selectFrom("audit_log")
        .select(["action", "detail"])
        .executeTakeFirstOrThrow();

      expect(audit).toEqual({
        action: "image.reject",
        detail: "نمایش سلاح در تصویر",
      });
    });

    it("refuses the same file again, on any auction, but accepts a different one", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const other = await signUp("seller", "فروشنده دیگر", "other@example.com");

      const admin = await signInAdmin();
      const first = await seedAuction(seller.id);
      const second = await seedAuction(other.id, "کالای دیگر");

      await upload(seller.agent, first, png(5));

      const [item] = await queue(admin);

      await decide(admin, item.id, {
        decision: "reject",
        reason: "نمایش سلاح در تصویر",
      });

      const again = await upload(other.agent, second, png(5));

      expect(again.status).toBe(422);
      expect(again.body.code).toBe("IMAGE_BLOCKED");

      expect(
        await db
          .selectFrom("auction_images")
          .select("id")
          .where("auction_id", "=", second)
          .execute(),
      ).toHaveLength(0);

      expect((await upload(other.agent, second, png(6))).body.status).toBe(
        "pending",
      );
    });

    it("hides copies of a rejected file that are already on other auctions", async () => {
      const a = await signUp("seller", "فروشنده یک", "a@example.com");
      const b = await signUp("seller", "فروشنده دو", "b@example.com");

      const admin = await signInAdmin();
      const first = await seedAuction(a.id);
      const second = await seedAuction(b.id, "کالای دیگر");

      await upload(a.agent, first, png(7));
      await upload(b.agent, second, png(7));

      const [item] = await queue(admin);

      await decide(admin, item.id, {
        decision: "reject",
        reason: "نمایش سلاح در تصویر",
      });

      expect(await queue(admin, "rejected")).toHaveLength(2);
    });

    it("lets an administrator override a rejection, which also lifts the block", async () => {
      useModerator(aiSays("rejected"));

      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const admin = await signInAdmin();
      const id = await seedAuction(seller.id);

      await upload(seller.agent, id, png(3));

      const [item] = await queue(admin, "rejected");

      // مدیر رد خودکار AI را تأیید می‌کند و hash وارد blocklist می‌شود.
      const rejected = await decide(admin, item.id, {
        decision: "reject",
        reason: "تأیید رد خودکار",
      });

      expect(rejected.status).toBe(200);
      expect(rejected.body.image.status).toBe("rejected");

      // تا وقتی تصویر در blocklist است، بارگذاری مجدد آن ممنوع است.
      expect((await upload(seller.agent, id, png(3))).status).toBe(422);

      // مدیر می‌تواند تصمیم رد را تغییر دهد؛ این کار blocklist را نیز پاک می‌کند.
      const approved = await decide(admin, item.id, {
        decision: "approve",
      });

      expect(approved.status).toBe(200);
      expect(approved.body.image.status).toBe("approved");

      expect((await detail(request.agent(app), id)).images).toHaveLength(1);

      // پس از تأیید تصویر، بارگذاری همان فایل در مزایده‌ی دیگر مجاز است.
      useModerator();

      const again = await signUp("seller", "فروشنده سه", "again@example.com");

      const next = await seedAuction(again.id, "کالای سوم");

      expect((await upload(again.agent, next, png(3))).status).toBe(201);
    });

    it("validates decisions and answers 404, 409, 403 and 401 where it should", async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const admin = await signInAdmin();
      const id = await seedAuction(seller.id);

      await upload(seller.agent, id, png(1));

      const [item] = await queue(admin);

      const noReason = await decide(admin, item.id, {
        decision: "reject",
      });

      expect(noReason.status).toBe(422);
      expect(noReason.body.fields).toHaveProperty("reason");

      expect((await decide(admin, 9999, { decision: "approve" })).status).toBe(
        404,
      );

      await decide(admin, item.id, { decision: "approve" });

      expect(
        (await decide(admin, item.id, { decision: "approve" })).status,
      ).toBe(409);

      expect(
        (await decide(seller.agent, item.id, { decision: "approve" })).status,
      ).toBe(403);

      expect((await seller.agent.get("/api/v1/admin/images")).status).toBe(403);
      expect((await request(app).get("/api/v1/admin/images")).status).toBe(401);
    });
  });

  describe("removing an auction", () => {
    const withBid = async () => {
      const seller = await signUp(
        "seller",
        "فروشنده نمونه",
        "seller@example.com",
      );

      const buyer = await signUp("buyer", "علی رضایی", "ali@example.com");
      const id = await seedAuction(seller.id);

      await db
        .insertInto("bids")
        .values({
          auction_id: id,
          user_id: buyer.id,
          amount: 1_000_000,
        })
        .execute();

      await db
        .updateTable("auctions")
        .set({
          highest_bid: 1_000_000,
          highest_bidder_id: buyer.id,
          bid_count: 1,
        })
        .where("id", "=", id)
        .execute();

      return { seller, buyer, id };
    };

    it("takes a running auction down, even with bids, and tells the seller and the bidders", async () => {
      const { seller, buyer, id } = await withBid();
      const admin = await signInAdmin();

      const res = await admin
        .post(`/api/v1/admin/auctions/${id}/remove`)
        .send({ reason: "تصویر نامناسب" });

      expect(res.status).toBe(200);
      expect(res.body.auction.status).toBe("rejected");

      expect((await request(app).get(`/api/v1/auctions/${id}`)).status).toBe(
        404,
      );

      expect((await buyer.agent.get("/api/v1/me/bids")).body.items).toEqual([]);

      expect((await notices(seller.id))[0].text).toContain("تصویر نامناسب");
      expect((await notices(buyer.id))[0].text).toContain("مزایده");

      const audit = await db
        .selectFrom("audit_log")
        .select(["action", "detail"])
        .executeTakeFirstOrThrow();

      expect(audit).toEqual({
        action: "auction.remove",
        detail: "تصویر نامناسب",
      });
    });

    it("needs a reason, a running auction and an administrator", async () => {
      const { seller, id } = await withBid();
      const admin = await signInAdmin();

      const missing = await admin
        .post(`/api/v1/admin/auctions/${id}/remove`)
        .send({});

      expect(missing.status).toBe(422);
      expect(missing.body.fields).toHaveProperty("reason");

      expect(
        (
          await admin
            .post(`/api/v1/admin/auctions/${id}/remove`)
            .send({ reason: "نقض قوانین" })
        ).status,
      ).toBe(200);

      expect(
        (
          await admin
            .post(`/api/v1/admin/auctions/${id}/remove`)
            .send({ reason: "نقض قوانین" })
        ).status,
      ).toBe(409);

      expect(
        (
          await admin
            .post("/api/v1/admin/auctions/9999/remove")
            .send({ reason: "نقض قوانین" })
        ).status,
      ).toBe(404);

      expect(
        (
          await seller.agent
            .post(`/api/v1/admin/auctions/${id}/remove`)
            .send({ reason: "نقض قوانین" })
        ).status,
      ).toBe(403);
    });
  });
});
