import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database } from "../../db/types.js";
import type { Notifier } from "../notifications/notifier.js";
import { templates } from "../notifications/templates.js";

export const ENDING_SOON_MS = 2 * 60 * 60 * 1000;

export const createEndingSoonJob = (
  db: Kysely<Database>,
  notifier: Notifier,
  options: { now?: () => Date; windowMs?: number } = {},
) => ({
  async run(): Promise<number> {
    const now = options.now ? options.now() : new Date();
    const until = new Date(
      now.getTime() + (options.windowMs ?? ENDING_SOON_MS),
    );

    const due = await db
      .updateTable("auctions")
      .set({ ending_notified_round: sql<number>`round` })
      .where("status", "=", "running")
      .where("hidden_at", "is", null)
      .where("end_at", ">", now)
      .where("end_at", "<=", until)
      .where(sql<boolean>`ending_notified_round < round`)
      .returning(["id", "title", "seller_id"])
      .execute();

    let sent = 0;
    for (const auction of due) {
      const bidders = await db
        .selectFrom("bids")
        .select("user_id")
        .distinct()
        .where("auction_id", "=", auction.id)
        .where("status", "=", "active")
        .execute();
      const watchers = await db
        .selectFrom("favorites")
        .select("user_id")
        .where("auction_id", "=", auction.id)
        .execute();

      const recipients = new Set(
        [...bidders, ...watchers].map((row) => row.user_id),
      );
      recipients.delete(auction.seller_id);
      for (const userId of recipients) {
        await notifier.notify({
          userId,
          ...templates.endingSoon({
            auctionId: auction.id,
            title: auction.title,
          }),
        });
        sent += 1;
      }
    }
    return sent;
  },
});
