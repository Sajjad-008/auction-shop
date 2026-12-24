import { AppError, messages } from "../../errors.js";
import { can } from "../identity/access.js";
import type { PublicUser } from "../identity/service.js";
import { noopNotifier } from "../notifications/notifier.js";
import type { Notifier } from "../notifications/notifier.js";
import { templates } from "../notifications/templates.js";
import type {
  BiddingRepository,
  BidResponse,
  PlaceBidOutcome,
} from "./repository.js";

export interface BiddingOptions {
  notifier?: Notifier;
  now?: () => Date;
}

type Rejected = Extract<PlaceBidOutcome, { kind: "rejected" }>;

const toError = (outcome: Rejected): AppError => {
  switch (outcome.reason) {
    case "NOT_FOUND":
      return new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);
    case "ENDED":
      return new AppError(409, "AUCTION_ENDED", messages.auctionEnded);
    case "ALREADY_HIGHEST":
      return new AppError(409, "ALREADY_HIGHEST", messages.alreadyHighest);
    case "KEY_REUSED":
      return new AppError(422, "IDEMPOTENCY_KEY_REUSED", messages.keyReused);
    case "FINE_UNPAID":
      return new AppError(403, "FINE_UNPAID", messages.fineUnpaid);
    case "BARRED":
      return new AppError(403, "BIDDER_BARRED", messages.bidderBarred);
    case "TOO_LOW": {
      const minimum = outcome.minNextBid ?? 0;
      return new AppError(
        409,
        "BID_TOO_LOW",
        `حداقل مبلغ پیشنهاد ${minimum.toLocaleString("fa-IR")} تومان است.`,
        undefined,
        { minNextBid: minimum },
      );
    }
  }
};

export const createBiddingService = (
  repo: BiddingRepository,
  options: BiddingOptions = {},
) => {
  const now = options.now ?? (() => new Date());
  const notifier = options.notifier ?? noopNotifier;

  return {
    async placeBid(
      user: PublicUser,
      auctionId: number,
      amount: number,
      idempotencyKey: string,
    ): Promise<{ replayed: boolean; response: BidResponse }> {
      if (!can(user, "bids.place")) {
        throw new AppError(403, "ROLE_NOT_ALLOWED", messages.roleNotAllowed);
      }

      const outcome = await repo.placeBid({
        auctionId,
        userId: user.id,
        amount,
        idempotencyKey,
        now: now(),
      });

      if (outcome.kind === "rejected") throw toError(outcome);

      if (outcome.kind === "placed") {
        const { title, previousLeaderId } = outcome.notice;
        const amount = outcome.response.bid.amount;

        await notifier.notify({
          userId: user.id,
          ...templates.bidPlaced({ auctionId, title, amount }),
        });

        if (previousLeaderId !== null && previousLeaderId !== user.id) {
          await notifier.notify({
            userId: previousLeaderId,
            ...templates.outbid({ auctionId, title, amount }),
          });
        }
      }

      return {
        replayed: outcome.kind === "replayed",
        response: outcome.response,
      };
    },
  };
};

export type BiddingService = ReturnType<typeof createBiddingService>;
