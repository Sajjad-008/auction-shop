import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database } from "../../db/types.js";

export interface BidResponse {
  bid: { id: number; amount: number; at: string };
  auction: {
    id: number;
    currentPrice: number;
    minNextBid: number;
    bidCount: number;
    endAt: string;
  };
}

export interface BidNotice {
  title: string;
  previousLeaderId: number | null;
}

export type RejectionReason =
  | "NOT_FOUND"
  | "ENDED"
  | "ALREADY_HIGHEST"
  | "TOO_LOW"
  | "KEY_REUSED"
  | "FINE_UNPAID"
  | "BARRED";

export type PlaceBidOutcome =
  | { kind: "placed"; response: BidResponse; notice: BidNotice }
  | { kind: "replayed"; response: BidResponse }
  | { kind: "rejected"; reason: RejectionReason; minNextBid?: number };

export interface PlaceBidCommand {
  auctionId: number;
  userId: number;
  amount: number;
  idempotencyKey: string;
  now: Date;
}

export interface BiddingRepository {
  placeBid(command: PlaceBidCommand): Promise<PlaceBidOutcome>;
}

class Rollback extends Error {
  readonly outcome: PlaceBidOutcome;

  constructor(outcome: PlaceBidOutcome) {
    super("rollback");
    this.outcome = outcome;
  }
}

export const createBiddingRepository = (
  db: Kysely<Database>,
): BiddingRepository => ({
  async placeBid({ auctionId, userId, amount, idempotencyKey, now }) {
    const fingerprint = `${auctionId}:${amount}`;

    try {
      return await db
        .transaction()
        .execute(async (trx): Promise<PlaceBidOutcome> => {
          const claimed = await trx
            .insertInto("idempotency_keys")
            .values({ user_id: userId, key: idempotencyKey, fingerprint })
            .onConflict((conflict) =>
              conflict.columns(["user_id", "key"]).doNothing(),
            )
            .returning("key")
            .executeTakeFirst();

          if (!claimed) {
            const existing = await trx
              .selectFrom("idempotency_keys")
              .select(["fingerprint", "response"])
              .where("user_id", "=", userId)
              .where("key", "=", idempotencyKey)
              .executeTakeFirstOrThrow();

            if (
              existing.fingerprint !== fingerprint ||
              existing.response === null
            ) {
              throw new Rollback({ kind: "rejected", reason: "KEY_REUSED" });
            }

            return {
              kind: "replayed",
              response: JSON.parse(existing.response) as BidResponse,
            };
          }

          const unpaidFine = await trx
            .selectFrom("penalties")
            .select("id")
            .where("user_id", "=", userId)
            .where("status", "=", "unpaid")
            .limit(1)
            .executeTakeFirst();

          if (unpaidFine) {
            throw new Rollback({ kind: "rejected", reason: "FINE_UNPAID" });
          }

          const barred = await trx
            .selectFrom("settlements")
            .select("id")
            .where("auction_id", "=", auctionId)
            .where("winner_id", "=", userId)
            .where("status", "=", "defaulted")
            .limit(1)
            .executeTakeFirst();

          if (barred) {
            throw new Rollback({ kind: "rejected", reason: "BARRED" });
          }

          const updated = await trx
            .updateTable("auctions")
            .set((eb) => ({
              highest_bid: amount,
              highest_bidder_id: userId,
              bid_count: eb("bid_count", "+", 1),
            }))
            .where("id", "=", auctionId)
            .where("status", "=", "running")
            .where("end_at", ">", now)
            .where(
              sql<boolean>`${amount} >= coalesce(highest_bid + bid_step, start_price)`,
            )
            .where(sql<boolean>`highest_bidder_id is distinct from ${userId}`)
            .returning(["bid_count", "bid_step", "end_at"])
            .executeTakeFirst();

          if (!updated) {
            const current = await trx
              .selectFrom("auctions")
              .select([
                "status",
                "end_at",
                "highest_bid",
                "highest_bidder_id",
                "bid_step",
                "start_price",
              ])
              .where("id", "=", auctionId)
              .executeTakeFirst();

            if (
              !current ||
              current.status !== "running" ||
              current.end_at === null
            ) {
              throw new Rollback({ kind: "rejected", reason: "NOT_FOUND" });
            }

            if (current.end_at.getTime() <= now.getTime()) {
              throw new Rollback({ kind: "rejected", reason: "ENDED" });
            }

            if (current.highest_bidder_id === userId) {
              throw new Rollback({
                kind: "rejected",
                reason: "ALREADY_HIGHEST",
              });
            }

            const minNextBid =
              current.highest_bid === null
                ? current.start_price
                : current.highest_bid + current.bid_step;

            throw new Rollback({
              kind: "rejected",
              reason: "TOO_LOW",
              minNextBid,
            });
          }

          const bid = await trx
            .insertInto("bids")
            .values({
              auction_id: auctionId,
              user_id: userId,
              amount,
              created_at: now,
            })
            .returning(["id", "created_at"])
            .executeTakeFirstOrThrow();

          // برنده‌ی قبلی: صاحب بالاترین پیشنهاد فعالِ کمتر از این مبلغ
          const previous = await trx
            .selectFrom("bids")
            .select("user_id")
            .where("auction_id", "=", auctionId)
            .where("status", "=", "active")
            .where("amount", "<", amount)
            .orderBy("amount", "desc")
            .limit(1)
            .executeTakeFirst();

          const titled = await trx
            .selectFrom("auctions")
            .select("title")
            .where("id", "=", auctionId)
            .executeTakeFirstOrThrow();

          const response: BidResponse = {
            bid: { id: bid.id, amount, at: bid.created_at.toISOString() },
            auction: {
              id: auctionId,
              currentPrice: amount,
              minNextBid: amount + updated.bid_step,
              bidCount: updated.bid_count,
              endAt: updated.end_at ? updated.end_at.toISOString() : "",
            },
          };

          await trx
            .updateTable("idempotency_keys")
            .set({ response: JSON.stringify(response) })
            .where("user_id", "=", userId)
            .where("key", "=", idempotencyKey)
            .execute();

          return {
            kind: "placed",
            response,
            notice: {
              title: titled.title,
              previousLeaderId: previous?.user_id ?? null,
            },
          };
        });
    } catch (error) {
      if (error instanceof Rollback) return error.outcome;
      throw error;
    }
  },
});
