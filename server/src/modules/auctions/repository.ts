import { sql } from "kysely";
import type { Kysely } from "kysely";
import { refreshCover } from "../../db/cover.js";
import type {
  AuctionRow,
  AuctionStatus,
  CategoryRow,
  Database,
  ImageReviewStatus,
} from "../../db/types.js";

export type AuctionWithCategory = AuctionRow & {
  category_slug: string;
  category_name: string;
};

export type MyBidRow = AuctionWithCategory & {
  my_best_bid: number | null;
};

export type ListSort = "end" | "newest" | "priceAsc" | "priceDesc" | "bids";

export interface NewAuctionRecord {
  sellerId: number;
  categoryId: number;
  title: string;
  description: string;
  searchText: string;
  startPrice: number;
  bidStep: number;
  durationMinutes: number;
  status: AuctionStatus;
  reviewReason: string | null;
  reviewedAt: Date | null;
  publishedAt: Date | null;
  endAt: Date | null;
}

export interface ListFilters {
  category?: string;
  words: string[];
  status?: "running" | "ended";
  sort: ListSort;
  page: number;
  pageSize: number;
  now: Date;
}

export interface BidRecord {
  userId: number;
  userName: string;
  amount: number;
  createdAt: Date;
}

export interface PendingRecord {
  id: number;
  title: string;
  description: string;
  categorySlug: string;
  categoryName: string;
  sellerName: string;
  createdAt: Date;
}

export interface ReviewPatch {
  status: AuctionStatus;
  reviewReason: string | null;
  reviewedBy: number | null;
  reviewedAt: Date;
  publishedAt: Date | null;
  endAt: Date | null;
}

export interface ImageInfo {
  position: number;
  review_status: ImageReviewStatus;
}

export interface NewImage {
  contentType: string;
  data: Buffer;
  hash: string;
  status: ImageReviewStatus;
  reason: string | null;
}

export interface LivePatch {
  description: string;
  searchText: string;
  title?: string;
  categoryId?: number;
  startPrice?: number;
  bidStep?: number;
}

export interface AuctionsRepository {
  listCategories(): Promise<CategoryRow[]>;
  findCategoryBySlug(slug: string): Promise<CategoryRow | undefined>;
  insertAuction(record: NewAuctionRecord): Promise<number>;
  findAuction(id: number): Promise<AuctionWithCategory | undefined>;

  listPublic(
    filters: ListFilters,
  ): Promise<{ rows: AuctionWithCategory[]; total: number }>;

  listBySeller(sellerId: number): Promise<AuctionWithCategory[]>;
  listWithMyBids(userId: number): Promise<MyBidRow[]>;
  listPending(): Promise<PendingRecord[]>;
  listBids(auctionId: number): Promise<BidRecord[]>;
  deleteAuction(id: number): Promise<void>;

  addImage(
    auctionId: number,
    image: NewImage,
    max: number,
  ): Promise<number | undefined>;

  listImages(auctionId: number): Promise<ImageInfo[]>;

  removeImage(auctionId: number, position: number): Promise<boolean>;

  findImage(
    auctionId: number,
    position: number,
  ): Promise<
    | {
        contentType: string;
        data: Buffer;
        review_status: ImageReviewStatus;
      }
    | undefined
  >;

  applyReview(id: number, patch: ReviewPatch): Promise<void>;

  updateRejected(
    id: number,
    patch: Omit<NewAuctionRecord, "sellerId">,
  ): Promise<boolean>;

  updateLive(id: number, patch: LivePatch, now: Date): Promise<boolean>;

  adminRemove(
    id: number,
    reason: string,
    adminId: number,
    now: Date,
  ): Promise<boolean>;

  listBidderIds(auctionId: number): Promise<number[]>;
}

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, "\\$&");

const orderBy = {
  end: sql`a.end_at asc, a.id asc`,
  newest: sql`a.published_at desc, a.id desc`,
  priceAsc: sql`coalesce(a.highest_bid, a.start_price) asc, a.id asc`,
  priceDesc: sql`coalesce(a.highest_bid, a.start_price) desc, a.id desc`,
  bids: sql`a.bid_count desc, a.id asc`,
};

export const createAuctionsRepository = (
  db: Kysely<Database>,
): AuctionsRepository => {
  const withCategory = () =>
    db
      .selectFrom("auctions as a")
      .innerJoin("categories as c", "c.id", "a.category_id")
      .selectAll("a")
      .select(["c.slug as category_slug", "c.name as category_name"]);

  return {
    listCategories: () =>
      db.selectFrom("categories").selectAll().orderBy("id").execute(),

    findCategoryBySlug: (slug) =>
      db
        .selectFrom("categories")
        .selectAll()
        .where("slug", "=", slug)
        .executeTakeFirst(),

    insertAuction: async (record) => {
      const row = await db
        .insertInto("auctions")
        .values({
          seller_id: record.sellerId,
          category_id: record.categoryId,
          title: record.title,
          description: record.description,
          search_text: record.searchText,
          start_price: record.startPrice,
          bid_step: record.bidStep,
          duration_minutes: record.durationMinutes,
          status: record.status,
          review_reason: record.reviewReason,
          reviewed_at: record.reviewedAt,
          published_at: record.publishedAt,
          end_at: record.endAt,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      return row.id;
    },

    findAuction: (id) =>
      withCategory().where("a.id", "=", id).executeTakeFirst(),

    listPublic: async (filters) => {
      let query = db
        .selectFrom("auctions as a")
        .innerJoin("categories as c", "c.id", "a.category_id")
        .where("a.status", "=", "running")
        .where("a.hidden_at", "is", null);

      if (filters.category) {
        const node = await db
          .selectFrom("categories")
          .select("path")
          .where("slug", "=", filters.category)
          .executeTakeFirst();

        if (!node) return { rows: [], total: 0 };

        query = query.where("c.path", "like", `${node.path}%`);
      }

      for (const word of filters.words) {
        query = query.where("a.search_text", "like", `%${escapeLike(word)}%`);
      }

      if (filters.status === "running") {
        query = query.where("a.end_at", ">", filters.now);
      }

      if (filters.status === "ended") {
        query = query.where("a.end_at", "<=", filters.now);
      }

      const rows = await query
        .selectAll("a")
        .select(["c.slug as category_slug", "c.name as category_name"])
        .orderBy(orderBy[filters.sort])
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
        .execute();

      const counted = await query
        .select(sql<number>`count(*)`.as("total"))
        .executeTakeFirstOrThrow();

      return { rows, total: counted.total };
    },

    listBySeller: (sellerId) =>
      withCategory()
        .where("a.seller_id", "=", sellerId)
        .orderBy("a.id", "desc")
        .execute(),

    listWithMyBids: (userId) =>
      db
        .selectFrom("auctions as a")
        .innerJoin("categories as c", "c.id", "a.category_id")
        .innerJoin("bids as b", "b.auction_id", "a.id")
        .where("b.user_id", "=", userId)
        .where("b.status", "=", "active")
        .where("a.status", "=", "running")
        .groupBy(["a.id", "c.slug", "c.name"])
        .selectAll("a")
        .select(["c.slug as category_slug", "c.name as category_name"])
        .select((eb) => eb.fn.max("b.amount").as("my_best_bid"))
        .orderBy("a.id", "desc")
        .execute(),

    listPending: async () => {
      const rows = await db
        .selectFrom("auctions as a")
        .innerJoin("categories as c", "c.id", "a.category_id")
        .innerJoin("users as u", "u.id", "a.seller_id")
        .where("a.status", "=", "pending_review")
        .select([
          "a.id",
          "a.title",
          "a.description",
          "a.created_at",
          "c.slug as category_slug",
          "c.name as category_name",
          "u.name as seller_name",
        ])
        .orderBy("a.id")
        .execute();

      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        categorySlug: row.category_slug,
        categoryName: row.category_name,
        sellerName: row.seller_name,
        createdAt: row.created_at,
      }));
    },

    listBids: async (auctionId) => {
      const rows = await db
        .selectFrom("bids as b")
        .innerJoin("users as u", "u.id", "b.user_id")
        .where("b.auction_id", "=", auctionId)
        .where("b.status", "=", "active")
        .select([
          "b.user_id",
          "u.name as user_name",
          "b.amount",
          "b.created_at",
        ])
        .orderBy("b.amount", "desc")
        .execute();

      return rows.map((row) => ({
        userId: row.user_id,
        userName: row.user_name,
        amount: row.amount,
        createdAt: row.created_at,
      }));
    },

    deleteAuction: async (id) => {
      await db.deleteFrom("auctions").where("id", "=", id).execute();
    },

    // قفل ردیف مزایده، تا دو بارگذاری هم‌زمان یک جایگاه نگیرند
    addImage: (auctionId, image, max) =>
      db.transaction().execute(async (trx): Promise<number | undefined> => {
        await trx
          .selectFrom("auctions")
          .select("id")
          .where("id", "=", auctionId)
          .forUpdate()
          .executeTakeFirstOrThrow();

        const { n } = await trx
          .selectFrom("auction_images")
          .select(sql<number>`count(*)`.as("n"))
          .where("auction_id", "=", auctionId)
          .executeTakeFirstOrThrow();

        const count = Number(n);
        if (count >= max) return undefined;

        await trx
          .insertInto("auction_images")
          .values({
            auction_id: auctionId,
            position: count + 1,
            content_type: image.contentType,
            data: image.data,
            content_hash: image.hash,
            review_status: image.status,
            review_reason: image.reason,
          })
          .execute();

        await refreshCover(trx, auctionId);
        return count + 1;
      }),

    listImages: (auctionId) =>
      db
        .selectFrom("auction_images")
        .select(["position", "review_status"])
        .where("auction_id", "=", auctionId)
        .orderBy("position")
        .execute(),

    // بعد از حذف، شماره‌ی تصویرهای بعدی یکی کم می‌شود تا جایگاه‌ها پیوسته بمانند
    removeImage: (auctionId, position) =>
      db.transaction().execute(async (trx): Promise<boolean> => {
        await trx
          .selectFrom("auctions")
          .select("id")
          .where("id", "=", auctionId)
          .forUpdate()
          .executeTakeFirstOrThrow();

        const removed = await trx
          .deleteFrom("auction_images")
          .where("auction_id", "=", auctionId)
          .where("position", "=", position)
          .executeTakeFirst();

        if (Number(removed.numDeletedRows) === 0) return false;

        await trx
          .updateTable("auction_images")
          .set({ position: sql<number>`position - 1` })
          .where("auction_id", "=", auctionId)
          .where("position", ">", position)
          .execute();

        await refreshCover(trx, auctionId);
        return true;
      }),

    async findImage(auctionId, position) {
      const row = await db
        .selectFrom("auction_images")
        .select(["content_type", "data", "review_status"])
        .where("auction_id", "=", auctionId)
        .where("position", "=", position)
        .executeTakeFirst();

      return row
        ? {
            contentType: row.content_type,
            data: row.data,
            review_status: row.review_status,
          }
        : undefined;
    },

    // شرط در خود دستور است تا ویرایش هم‌زمان با پیشنهاد یا پایان مزایده تداخل نکند
    async updateLive(id, patch, now) {
      const touchesTerms =
        patch.title !== undefined ||
        patch.categoryId !== undefined ||
        patch.startPrice !== undefined ||
        patch.bidStep !== undefined;

      let query = db
        .updateTable("auctions")
        .set({
          description: patch.description,
          search_text: patch.searchText,
          edited_at: now,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.categoryId !== undefined
            ? { category_id: patch.categoryId }
            : {}),
          ...(patch.startPrice !== undefined
            ? { start_price: patch.startPrice }
            : {}),
          ...(patch.bidStep !== undefined ? { bid_step: patch.bidStep } : {}),
        })
        .where("id", "=", id)
        .where("status", "=", "running")
        .where("end_at", ">", now);

      if (touchesTerms) {
        query = query.where("bid_count", "=", 0);
      }

      const result = await query.executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    async adminRemove(id, reason, adminId, now) {
      const result = await db
        .updateTable("auctions")
        .set({
          status: "rejected",
          review_reason: reason,
          reviewed_by: adminId,
          reviewed_at: now,
        })
        .where("id", "=", id)
        .where("status", "=", "running")
        .executeTakeFirst();

      return Number(result.numUpdatedRows) > 0;
    },

    async listBidderIds(auctionId) {
      const rows = await db
        .selectFrom("bids")
        .select("user_id")
        .distinct()
        .where("auction_id", "=", auctionId)
        .where("status", "=", "active")
        .execute();

      return rows.map((row) => row.user_id);
    },

    applyReview: async (id, patch) => {
      await db
        .updateTable("auctions")
        .set({
          status: patch.status,
          review_reason: patch.reviewReason,
          reviewed_by: patch.reviewedBy,
          reviewed_at: patch.reviewedAt,
          published_at: patch.publishedAt,
          end_at: patch.endAt,
        })
        .where("id", "=", id)
        .execute();
    },

    // فقط وقتی مزایده هنوز «ردشده» است؛ شرط در خود دستور است تا دو ویرایش هم‌زمان تداخل نکنند
    async updateRejected(id, patch) {
      const result = await db
        .updateTable("auctions")
        .set({
          category_id: patch.categoryId,
          title: patch.title,
          description: patch.description,
          search_text: patch.searchText,
          start_price: patch.startPrice,
          bid_step: patch.bidStep,
          duration_minutes: patch.durationMinutes,
          status: patch.status,
          review_reason: patch.reviewReason,
          reviewed_by: null,
          reviewed_at: patch.reviewedAt,
          published_at: patch.publishedAt,
          end_at: patch.endAt,
        })
        .where("id", "=", id)
        .where("status", "=", "rejected")
        .executeTakeFirst();

      return Number(result.numUpdatedRows) > 0;
    },
  };
};
