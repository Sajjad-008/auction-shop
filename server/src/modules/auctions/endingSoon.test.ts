import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../../db/connection.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import { normalizeText } from "../moderation/normalize.js";
import { createNotifier } from "../notifications/notifier.js";
import { createNotificationsRepository } from "../notifications/repository.js";
import { createEndingSoonJob } from "./endingSoon.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the ending-soon notification tests are skipped.",
  );
}

const NOW = new Date("2026-12-24T12:00:00.000Z");
const inMinutes = (value: number) => new Date(NOW.getTime() + value * 60_000);

describe.skipIf(!url)("ending-soon notifications", () => {
  let db: ReturnType<typeof createDb>;
  let job: ReturnType<typeof createEndingSoonJob>;
  let categoryId: number;

  const addUser = async (name: string, role: "buyer" | "seller" = "buyer") =>
    (
      await db
        .insertInto("users")
        .values({
          name,
          email: `${Math.random().toString(36).slice(2)}@example.com`,
          password_hash: "x",
          role,
        })
        .returning("id")
        .executeTakeFirstOrThrow()
    ).id;

  const addAuction = async (
    sellerId: number,
    o: {
      endInMinutes?: number;
      status?: "running" | "pending_review";
      hidden?: boolean;
      round?: number;
    } = {},
  ): Promise<number> => {
    const title = "ساعت مچی کلاسیک";
    const description =
      "توضیحات نمونه برای این کالا که به اندازه‌ی کافی بلند است.";
    const status = o.status ?? "running";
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
          status,
          published_at: status === "running" ? NOW : null,
          end_at: status === "running" ? inMinutes(o.endInMinutes ?? 90) : null,
          hidden_at: o.hidden ? NOW : null,
          round: o.round ?? 1,
        })
        .returning("id")
        .executeTakeFirstOrThrow()
    ).id;
  };

  const bid = (
    auctionId: number,
    userId: number,
    amount: number,
    status: "active" | "void" = "active",
  ) =>
    db
      .insertInto("bids")
      .values({ auction_id: auctionId, user_id: userId, amount, status })
      .execute();
  const favorite = (auctionId: number, userId: number) =>
    db
      .insertInto("favorites")
      .values({ user_id: userId, auction_id: auctionId })
      .execute();
  const sent = () =>
    db
      .selectFrom("notifications")
      .select(["user_id", "type", "link"])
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
    job = createEndingSoonJob(
      db,
      createNotifier(createNotificationsRepository(db)),
      { now: () => NOW },
    );
  });

  beforeEach(async () => {
    await sql`truncate table favorites, notifications, bids, auctions, sessions, users restart identity cascade`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  it("tells bidders and people who saved the auction, once each, but not the seller or outbid-voided users", async () => {
    const seller = await addUser("فروشنده", "seller");
    const ali = await addUser("علی");
    const maryam = await addUser("مریم");
    const reza = await addUser("رضا");
    const voided = await addUser("باطل");
    const id = await addAuction(seller);
    await bid(id, ali, 1_000_000);
    await bid(id, reza, 1_100_000);
    await bid(id, reza, 1_200_000);
    await bid(id, voided, 900_000, "void");
    await favorite(id, maryam);
    await favorite(id, reza);
    await favorite(id, seller);

    expect(await job.run()).toBe(3);
    const rows = await sent();
    expect(rows.map((r) => r.user_id).sort()).toEqual(
      [ali, maryam, reza].sort(),
    );
    expect(
      rows.every((r) => r.type === "ending" && r.link === `/auction/${id}`),
    ).toBe(true);
  });

  it("ignores auctions that end later, have ended, are hidden or are not running", async () => {
    const seller = await addUser("فروشنده", "seller");
    const ali = await addUser("علی");
    for (const o of [
      { endInMinutes: 130 },
      { endInMinutes: -5 },
      { hidden: true },
      { status: "pending_review" as const },
    ]) {
      const id = await addAuction(seller, o);
      await favorite(id, ali);
    }
    expect(await job.run()).toBe(0);
    expect(await sent()).toEqual([]);
  });

  it("does not repeat itself", async () => {
    const seller = await addUser("فروشنده", "seller");
    const ali = await addUser("علی");
    await favorite(await addAuction(seller), ali);
    expect(await job.run()).toBe(1);
    expect(await job.run()).toBe(0);
    expect(await sent()).toHaveLength(1);
  });

  it("tells people again when the auction is re-opened for a new round", async () => {
    const seller = await addUser("فروشنده", "seller");
    const ali = await addUser("علی");
    const id = await addAuction(seller);
    await favorite(id, ali);
    await job.run();

    await db
      .updateTable("auctions")
      .set({ round: 2 })
      .where("id", "=", id)
      .execute();
    expect(await job.run()).toBe(1);
  });
});
