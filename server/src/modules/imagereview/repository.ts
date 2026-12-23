import type { Kysely } from "kysely";
import { refreshCover } from "../../db/cover.js";
import type { Database, ImageReviewStatus } from "../../db/types.js";

export interface ReviewImageRecord {
  id: number;
  auction_id: number;
  position: number;
  review_status: ImageReviewStatus;
  review_reason: string | null;
  content_hash: string;
  auction_title: string;
  seller_id: number;
  seller_name: string;
}

export interface ImageReviewRepository {
  list(status: "pending" | "rejected"): Promise<ReviewImageRecord[]>;
  findById(id: number): Promise<ReviewImageRecord | undefined>;
  approve(image: ReviewImageRecord, adminId: number, now: Date): Promise<void>;
  reject(
    image: ReviewImageRecord,
    reason: string,
    adminId: number,
    now: Date,
  ): Promise<void>;
  isBlocked(hash: string): Promise<boolean>;
}

export const createImageReviewRepository = (
  db: Kysely<Database>,
): ImageReviewRepository => {
  const base = () =>
    db
      .selectFrom("auction_images as i")
      .innerJoin("auctions as a", "a.id", "i.auction_id")
      .innerJoin("users as u", "u.id", "a.seller_id")
      .select([
        "i.id",
        "i.auction_id",
        "i.position",
        "i.review_status",
        "i.review_reason",
        "i.content_hash",
        "a.title as auction_title",
        "a.seller_id",
        "u.name as seller_name",
      ]);

  return {
    list: (status) =>
      base()
        .where("i.review_status", "=", status)
        .orderBy("i.id", "desc")
        .limit(100)
        .execute(),

    findById: (id) => base().where("i.id", "=", id).executeTakeFirst(),

    async approve(image, adminId, now) {
      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable("auction_images")
          .set({
            review_status: "approved",
            review_reason: null,
            reviewed_by: adminId,
            reviewed_at: now,
          })
          .where("id", "=", image.id)
          .execute();
        await trx
          .deleteFrom("image_blocklist")
          .where("content_hash", "=", image.content_hash)
          .execute();
        await refreshCover(trx, image.auction_id);
      });
    },

    async reject(image, reason, adminId, now) {
      await db.transaction().execute(async (trx) => {
        const affected = await trx
          .updateTable("auction_images")
          .set({
            review_status: "rejected",
            review_reason: reason,
            reviewed_by: adminId,
            reviewed_at: now,
          })
          .where("content_hash", "=", image.content_hash)
          .where("review_status", "<>", "rejected")
          .returning("auction_id")
          .execute();
        await trx
          .insertInto("image_blocklist")
          .values({
            content_hash: image.content_hash,
            reason,
            created_by: adminId,
          })
          .onConflict((conflict) => conflict.column("content_hash").doNothing())
          .execute();
        for (const auctionId of new Set(
          affected.map((row) => row.auction_id),
        )) {
          await refreshCover(trx, auctionId);
        }
      });
    },

    async isBlocked(hash) {
      const row = await db
        .selectFrom("image_blocklist")
        .select("content_hash")
        .where("content_hash", "=", hash)
        .executeTakeFirst();
      return row !== undefined;
    },
  };
};
