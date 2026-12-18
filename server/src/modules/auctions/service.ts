import { AppError, messages } from "../../errors.js";
import type { AuctionStatus } from "../../db/types.js";
import type { PublicUser } from "../identity/service.js";
import { noopNotifier } from "../notifications/notifier.js";
import type { Notifier } from "../notifications/notifier.js";
import { templates } from "../notifications/templates.js";
import { noopAuditor } from "../audit/auditor.js";
import type { Auditor } from "../audit/auditor.js";
import type {
  ContentModerator,
  ModerationDecision,
} from "../moderation/moderator.js";
import { normalizeText } from "../moderation/normalize.js";
import { selectability } from "../categories/tree.js";
import { detectImageType } from "./imageType.js";
import { maskName } from "./mask.js";
import { computeMyStatus } from "./status.js";
import type { AuctionsRepository, AuctionWithCategory } from "./repository.js";
import type {
  CreateAuctionInput,
  DecisionInput,
  ListQuery,
} from "./schemas.js";

const MAX_IMAGES = 6;

export interface AuctionsOptions {
  moderator: ContentModerator;
  notifier?: Notifier;
  auditor?: Auditor;
  now?: () => Date;
}

export interface AuctionSummary {
  id: number;
  title: string;
  category: string;
  categoryName: string;
  image: string | null;
  startPrice: number;
  bidStep: number;
  currentPrice: number;
  minNextBid: number;
  bidCount: number;
  endAt: string | null;
  status: string;
  createdAt: string;
  round: number;
  archived: boolean;
}

const imageUrl = (id: number, position = 1): string =>
  `/api/v1/auctions/${id}/images/${position}`;

const imageNotFound = (): AppError =>
  new AppError(404, "IMAGE_NOT_FOUND", messages.imageNotFound);

export const toSummary = (a: AuctionWithCategory): AuctionSummary => ({
  id: a.id,
  title: a.title,
  category: a.category_slug,
  categoryName: a.category_name,
  image: a.has_image ? imageUrl(a.id) : null,
  startPrice: a.start_price,
  bidStep: a.bid_step,
  currentPrice: a.highest_bid ?? a.start_price,
  minNextBid:
    a.highest_bid === null ? a.start_price : a.highest_bid + a.bid_step,
  bidCount: a.bid_count,
  endAt: a.end_at ? a.end_at.toISOString() : null,
  status: a.status,
  createdAt: a.created_at.toISOString(),
  round: a.round,
  archived: a.hidden_at !== null,
});

const notFound = (): AppError =>
  new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);

export const createAuctionsService = (
  repo: AuctionsRepository,
  options: AuctionsOptions,
) => {
  const { moderator } = options;
  const notifier = options.notifier ?? noopNotifier;
  const auditor = options.auditor ?? noopAuditor;
  const now = options.now ?? (() => new Date());

  const canView = (a: AuctionWithCategory, viewer?: PublicUser): boolean => {
    if (a.status === "running" && a.hidden_at === null) return true;
    if (!viewer) return false;

    return (
      viewer.id === a.seller_id ||
      viewer.role === "admin" ||
      (a.status === "running" && viewer.id === a.highest_bidder_id)
    );
  };

  const mustOwn = async (
    id: number,
    seller: PublicUser,
  ): Promise<AuctionWithCategory> => {
    const found = await repo.findAuction(id);

    if (!found || found.seller_id !== seller.id) throw notFound();

    return found;
  };

  const mustFind = async (id: number): Promise<AuctionWithCategory> => {
    const found = await repo.findAuction(id);

    if (!found) throw notFound();

    return found;
  };

  const runModeration = async (
    input: CreateAuctionInput,
  ): Promise<ModerationDecision> => {
    try {
      return await moderator.check({
        title: input.title,
        description: input.description,
      });
    } catch {
      return {
        outcome: "needs_review",
        reason: messages.moderationUnavailable,
      };
    }
  };

  const evaluate = async (input: CreateAuctionInput) => {
    const categoryRows = await repo.listCategories();
    const fit = selectability(categoryRows, input.category);

    if (fit !== "ok") {
      throw new AppError(422, "VALIDATION_ERROR", messages.validation, {
        category:
          fit === "not_leaf"
            ? messages.categoryNotLeaf
            : messages.categoryUnknown,
      });
    }

    const category = categoryRows.find((row) => row.slug === input.category)!;

    const decision = await runModeration(input);
    const current = now();
    const published = decision.outcome === "approved";

    return {
      decision,
      outcome: (published
        ? "approved"
        : decision.outcome === "rejected"
          ? "rejected"
          : "pending") as "approved" | "rejected" | "pending",
      record: {
        categoryId: category.id,
        title: input.title,
        description: input.description,
        searchText: normalizeText(`${input.title} ${input.description}`),
        startPrice: input.startPrice,
        bidStep: input.bidStep,
        durationMinutes: input.durationMinutes,
        status: (published
          ? "running"
          : decision.outcome === "rejected"
            ? "rejected"
            : "pending_review") as AuctionStatus,
        reviewReason: decision.reason,
        reviewedAt: decision.outcome === "needs_review" ? null : current,
        publishedAt: published ? current : null,
        endAt: published
          ? new Date(current.getTime() + input.durationMinutes * 60_000)
          : null,
      },
    };
  };

  const tellSeller = (
    sellerId: number,
    auctionId: number,
    title: string,
    outcome: "approved" | "pending" | "rejected",
    reason: string | null,
  ) =>
    notifier.notify({
      userId: sellerId,
      ...(outcome === "approved"
        ? templates.reviewApproved({ auctionId, title })
        : outcome === "pending"
          ? templates.reviewPending({ title })
          : templates.reviewRejected({ title, reason })),
    });

  return {
    async create(
      seller: PublicUser,
      input: CreateAuctionInput,
    ): Promise<AuctionSummary> {
      const { record, outcome, decision } = await evaluate(input);

      const id = await repo.insertAuction({
        sellerId: seller.id,
        ...record,
      });

      await tellSeller(seller.id, id, input.title, outcome, decision.reason);

      return toSummary(await mustFind(id));
    },

    async update(
      id: number,
      seller: PublicUser,
      input: CreateAuctionInput,
    ): Promise<AuctionSummary> {
      const current = await mustOwn(id, seller);

      if (current.status !== "rejected") {
        throw new AppError(409, "INVALID_STATE", messages.invalidState);
      }

      const { record, outcome, decision } = await evaluate(input);

      if (!(await repo.updateRejected(id, record))) {
        throw new AppError(409, "INVALID_STATE", messages.invalidState);
      }

      await tellSeller(seller.id, id, input.title, outcome, decision.reason);

      return toSummary(await mustFind(id));
    },

    async listPublic(query: ListQuery) {
      const words = normalizeText(query.q ?? "")
        .split(" ")
        .filter(Boolean)
        .slice(0, 8);

      const { rows, total } = await repo.listPublic({
        category: query.category,
        words,
        status: query.status,
        sort: query.sort,
        page: query.page,
        pageSize: query.pageSize,
        now: now(),
      });

      return {
        items: rows.map(toSummary),
        page: query.page,
        pageSize: query.pageSize,
        total,
      };
    },

    async getDetail(id: number, viewer?: PublicUser) {
      const a = await repo.findAuction(id);

      if (!a || !canView(a, viewer)) throw notFound();

      const bids = await repo.listBids(id);
      const imageCount = await repo.countImages(id);
      const isOwner = viewer?.id === a.seller_id;
      const seesReason = isOwner || viewer?.role === "admin";
      const ended = a.end_at !== null && a.end_at.getTime() <= now().getTime();

      const hasBid =
        viewer !== undefined && bids.some((bid) => bid.userId === viewer.id);

      return {
        ...toSummary(a),
        description: a.description,
        durationMinutes: a.duration_minutes,
        images: Array.from({ length: imageCount }, (_, i) =>
          imageUrl(a.id, i + 1),
        ),
        minNextBid:
          a.highest_bid === null ? a.start_price : a.highest_bid + a.bid_step,
        isOwner,
        reviewReason: seesReason ? a.review_reason : null,
        myStatus: hasBid
          ? computeMyStatus({
              isHighest: a.highest_bidder_id === viewer?.id,
              ended,
            })
          : null,
        bids: bids.map((bid) => ({
          user: maskName(bid.userName),
          amount: bid.amount,
          at: bid.createdAt.toISOString(),
          mine: viewer?.id === bid.userId,
        })),
      };
    },

    async getImage(id: number, position: number, viewer?: PublicUser) {
      const a = await repo.findAuction(id);

      if (!a || !canView(a, viewer)) throw notFound();

      const image = await repo.findImage(id, position);

      if (!image) throw imageNotFound();

      return {
        ...image,
        isPublic: a.status === "running" && a.hidden_at === null,
      };
    },

    async addImage(id: number, seller: PublicUser, data: Buffer) {
      await mustOwn(id, seller);

      const type = detectImageType(data);

      if (!type) {
        throw new AppError(415, "INVALID_IMAGE", messages.invalidImage);
      }

      const position = await repo.addImage(id, type, data, MAX_IMAGES);

      if (position === undefined) {
        throw new AppError(
          409,
          "TOO_MANY_IMAGES",
          messages.tooManyAuctionImages,
        );
      }

      return { position };
    },

    async removeImage(
      id: number,
      position: number,
      seller: PublicUser,
    ): Promise<void> {
      await mustOwn(id, seller);

      if (!(await repo.removeImage(id, position))) throw imageNotFound();
    },

    async listMine(seller: PublicUser) {
      const rows = await repo.listBySeller(seller.id);

      return rows.map((a) => ({
        ...toSummary(a),
        reviewReason: a.review_reason,
      }));
    },

    async listMyBids(user: PublicUser) {
      const rows = await repo.listWithMyBids(user.id);
      const current = now().getTime();

      return rows.map((a) => ({
        ...toSummary(a),
        myBestBid: a.my_best_bid ?? 0,
        status: computeMyStatus({
          isHighest: a.highest_bidder_id === user.id,
          ended: a.end_at !== null && a.end_at.getTime() <= current,
        }),
      }));
    },

    async remove(id: number, seller: PublicUser): Promise<void> {
      const a = await mustOwn(id, seller);

      if (a.bid_count > 0) {
        throw new AppError(409, "AUCTION_HAS_BIDS", messages.auctionHasBids);
      }

      await repo.deleteAuction(id);
    },

    async listPending() {
      const rows = await repo.listPending();

      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        category: row.categorySlug,
        categoryName: row.categoryName,
        sellerName: row.sellerName,
        createdAt: row.createdAt.toISOString(),
      }));
    },

    async decide(
      id: number,
      admin: PublicUser,
      input: DecisionInput,
    ): Promise<AuctionSummary> {
      const a = await mustFind(id);

      if (a.status !== "pending_review" && a.status !== "rejected") {
        throw new AppError(409, "INVALID_STATE", messages.invalidState);
      }

      const current = now();

      if (input.decision === "approve") {
        await repo.applyReview(id, {
          status: "running",
          reviewReason: null,
          reviewedBy: admin.id,
          reviewedAt: current,
          publishedAt: current,
          endAt: new Date(current.getTime() + a.duration_minutes * 60_000),
        });
      } else {
        await repo.applyReview(id, {
          status: "rejected",
          reviewReason: input.reason ?? null,
          reviewedBy: admin.id,
          reviewedAt: current,
          publishedAt: null,
          endAt: null,
        });
      }

      await auditor.record({
        actorId: admin.id,
        action:
          input.decision === "approve" ? "auction.approve" : "auction.reject",
        targetType: "auction",
        targetId: id,
        detail: input.reason ?? null,
      });

      await tellSeller(
        a.seller_id,
        id,
        a.title,
        input.decision === "approve" ? "approved" : "rejected",
        input.reason ?? null,
      );

      return toSummary(await mustFind(id));
    },
  };
};

export type AuctionsService = ReturnType<typeof createAuctionsService>;
