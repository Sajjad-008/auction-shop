import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database } from "./types.js";

export const refreshCover = async (
  db: Kysely<Database>,
  auctionId: number,
): Promise<void> => {
  await sql`
    update auctions
    set cover_position = (
          select min(position) from auction_images
          where auction_id = ${auctionId} and review_status = 'approved'
        ),
        has_image = exists (select 1 from auction_images where auction_id = ${auctionId})
    where id = ${auctionId}
  `.execute(db);
};
