import type { Kysely } from "kysely";
import type { Database } from "../../db/types.js";
import type { AuctionWithCategory } from "../auctions/repository.js";

export interface FavoritesRepository {
  list(userId: number): Promise<AuctionWithCategory[]>;
  add(userId: number, auctionId: number): Promise<boolean>;
  remove(userId: number, auctionId: number): Promise<void>;
}

export const createFavoritesRepository = (
  db: Kysely<Database>,
): FavoritesRepository => ({
  list: (userId) =>
    db
      .selectFrom("favorites as f")
      .innerJoin("auctions as a", "a.id", "f.auction_id")
      .innerJoin("categories as c", "c.id", "a.category_id")
      .selectAll("a")
      .select(["c.slug as category_slug", "c.name as category_name"])
      .where("f.user_id", "=", userId)
      .where("a.status", "=", "running")
      .where("a.hidden_at", "is", null)
      .orderBy("f.created_at", "desc")
      .orderBy("a.id", "desc")
      .execute(),

  async add(userId, auctionId) {
    const visible = await db
      .selectFrom("auctions")
      .select("id")
      .where("id", "=", auctionId)
      .where("status", "=", "running")
      .where("hidden_at", "is", null)
      .executeTakeFirst();
    if (!visible) return false;

    await db
      .insertInto("favorites")
      .values({ user_id: userId, auction_id: auctionId })
      .onConflict((conflict) =>
        conflict.columns(["user_id", "auction_id"]).doNothing(),
      )
      .execute();
    return true;
  },

  async remove(userId, auctionId) {
    await db
      .deleteFrom("favorites")
      .where("user_id", "=", userId)
      .where("auction_id", "=", auctionId)
      .execute();
  },
});
