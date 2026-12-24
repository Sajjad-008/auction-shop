import type { AuctionStatus, ImageReviewStatus } from "../../db/types.js";
import { AppError, messages } from "../../errors.js";
import { noopAuditor } from "../audit/auditor.js";
import type { Auditor } from "../audit/auditor.js";
import { selectability } from "../categories/tree.js";
import { can } from "../identity/access.js";
import type { PublicUser } from "../identity/service.js";
import { hashImage, reviewAllImages } from "../moderation/imageModerator.js";
import type { ImageModerator } from "../moderation/imageModerator.js";
import type {
  ContentModerator,
  ModerationDecision,
} from "../moderation/moderator.js";
import { normalizeText } from "../moderation/normalize.js";
import { noopNotifier } from "../notifications/notifier.js";
import type { Notifier } from "../notifications/notifier.js";
import { templates } from "../notifications/templates.js";
import { detectImageType } from "./imageType.js";
import { maskName } from "./mask.js";
import type { AuctionsRepository, AuctionWithCategory } from "./repository.js";
import type {
  CreateAuctionInput,
  DecisionInput,
  ListQuery,
} from "./schemas.js";
import { computeMyStatus } from "./status.js";

export interface AuctionsOptions {
  moderator: ContentModerator;
  imageModerator?: ImageModerator;
  now?: () => Date;
  notifier?: Notifier;
  auditor?: Auditor;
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

const MAX_IMAGES = 6;

const imageUrl = (id: number, position = 1): string =>
  `/api/v1/auctions/${id}/images/${position}`;

// تصویر اصلی همیشه اولین تصویر «تأییدشده» است
export const toSummary = (a: AuctionWithCategory): AuctionSummary => {
  const currentPrice = a.highest_bid ?? a.start_price;

  return {
    id: a.id,
    title: a.title,
    category: a.category_slug,
    categoryName: a.category_name,
    image: a.cover_position === null ? null : imageUrl(a.id, a.cover_position),
    startPrice: a.start_price,
    bidStep: a.bid_step,
    currentPrice,
    minNextBid:
      a.highest_bid === null ? a.start_price : a.highest_bid + a.bid_step,
    bidCount: a.bid_count,
    endAt: a.end_at ? a.end_at.toISOString() : null,
    status: a.status,
    createdAt: a.created_at.toISOString(),
    round: a.round,
    archived: a.hidden_at !== null,
  };
};

const notFound = (): AppError =>
  new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);
const imageNotFound = (): AppError =>
  new AppError(404, "IMAGE_NOT_FOUND", messages.imageNotFound);
const invalidState = (): AppError =>
  new AppError(409, "INVALID_STATE", messages.invalidState);
const tooManyImages = (): AppError =>
  new AppError(409, "TOO_MANY_IMAGES", messages.tooManyAuctionImages);

export const createAuctionsService = (
  repo: AuctionsRepository,
  options: AuctionsOptions,
) => {
  const { moderator } = options;
  const imageModerator = options.imageModerator ?? reviewAllImages;
  const now = options.now ?? (() => new Date());
  const notifier = options.notifier ?? noopNotifier;
  const auditor = options.auditor ?? noopAuditor;

  // مزایده‌ی بایگانی‌شده یا منتشرنشده فقط برای فروشنده، مدیر و (در مزایده‌ی در جریان) برنده‌ی فعلی دیده می‌شود
  const canView = (a: AuctionWithCategory, viewer?: PublicUser): boolean => {
    if (a.status === "running" && a.hidden_at === null) return true;
    if (!viewer) return false;
    return (
      viewer.id === a.seller_id ||
      can(viewer, "auctions.review") ||
      (a.status === "running" && viewer.id === a.highest_bidder_id)
    );
  };

  const mustFind = async (id: number): Promise<AuctionWithCategory> => {
    const found = await repo.findAuction(id);
    if (!found) throw notFound();
    return found;
  };

  const mustOwn = async (
    id: number,
    seller: PublicUser,
  ): Promise<AuctionWithCategory> => {
    const found = await repo.findAuction(id);
    if (!found || found.seller_id !== seller.id) throw notFound();
    return found;
  };

  const runModeration = async (input: {
    title: string;
    description: string;
  }): Promise<ModerationDecision> => {
    try {
      return await moderator.check(input);
    } catch {
      // خطای سرویس بررسی هرگز به تأیید خودکار منجر نمی‌شود
      return {
        outcome: "needs_review",
        reason: messages.moderationUnavailable,
      };
    }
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

  // بررسی دسته و محتوا؛ مشترک بین ساخت مزایده و ارسال دوباره‌ی مزایده‌ی ردشده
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

  // ویرایش مزایده‌ی در جریان: مدت و زمان پایان هرگز تغییر نمی‌کند؛ بعد از اولین پیشنهاد فقط توضیحات
  const editRunning = async (
    current: AuctionWithCategory,
    input: CreateAuctionInput,
  ): Promise<AuctionSummary> => {
    const ended =
      current.end_at !== null && current.end_at.getTime() <= now().getTime();
    if (ended || current.hidden_at !== null) throw invalidState();

    const categoryChanged = input.category !== current.category_slug;
    const termsChanged =
      input.title !== current.title ||
      categoryChanged ||
      input.startPrice !== current.start_price ||
      input.bidStep !== current.bid_step;
    const descriptionChanged = input.description !== current.description;

    if (!termsChanged && !descriptionChanged) return toSummary(current);
    if (termsChanged && current.bid_count > 0)
      throw new AppError(409, "EDIT_LOCKED", messages.editLocked);

    let categoryId: number | undefined;
    if (categoryChanged) {
      const rows = await repo.listCategories();
      if (selectability(rows, input.category) !== "ok") {
        throw new AppError(422, "VALIDATION_ERROR", messages.validation, {
          category: messages.categoryNotLeaf,
        });
      }
      categoryId = rows.find((row) => row.slug === input.category)!.id;
    }

    // متن تازه دوباره بررسی می‌شود؛ اگر رد یا مشکوک باشد، نسخه‌ی تأییدشده‌ی قبلی می‌ماند
    if (input.title !== current.title || descriptionChanged) {
      const decision = await runModeration({
        title: input.title,
        description: input.description,
      });
      if (decision.outcome === "rejected") {
        throw new AppError(
          422,
          "CONTENT_REJECTED",
          decision.reason ?? messages.editRejected,
        );
      }
      if (decision.outcome === "needs_review") {
        throw new AppError(
          422,
          "CONTENT_NEEDS_REVIEW",
          messages.editNeedsReview,
        );
      }
    }

    const updated = await repo.updateLive(
      current.id,
      {
        description: input.description,
        searchText: normalizeText(`${input.title} ${input.description}`),
        ...(input.title !== current.title ? { title: input.title } : {}),
        ...(categoryId !== undefined ? { categoryId } : {}),
        ...(input.startPrice !== current.start_price
          ? { startPrice: input.startPrice }
          : {}),
        ...(input.bidStep !== current.bid_step
          ? { bidStep: input.bidStep }
          : {}),
      },
      now(),
    );
    if (!updated) throw invalidState();
    return toSummary(await mustFind(current.id));
  };

  return {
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

      const [bids, images] = await Promise.all([
        repo.listBids(id),
        repo.listImages(id),
      ]);
      const isOwner = viewer?.id === a.seller_id;
      const privileged = isOwner || can(viewer, "auctions.review");
      // تصویر غیرتأییدشده فقط برای فروشنده و مدیر دیده می‌شود
      const shown = privileged
        ? images
        : images.filter((image) => image.review_status === "approved");
      const ended = a.end_at !== null && a.end_at.getTime() <= now().getTime();
      const hasBid =
        viewer !== undefined && bids.some((bid) => bid.userId === viewer.id);

      return {
        ...toSummary(a),
        description: a.description,
        durationMinutes: a.duration_minutes,
        editedAt: a.edited_at ? a.edited_at.toISOString() : null,
        minNextBid:
          a.highest_bid === null ? a.start_price : a.highest_bid + a.bid_step,
        isOwner,
        reviewReason: privileged ? a.review_reason : null,
        myStatus: hasBid
          ? computeMyStatus({
              isHighest: a.highest_bidder_id === viewer?.id,
              ended,
            })
          : null,
        images: shown.map((image) => imageUrl(a.id, image.position)),
        imageStatuses: shown.map((image) => image.review_status),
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

      const privileged =
        can(viewer, "auctions.review") ||
        (viewer !== undefined && viewer.id === a.seller_id);
      if (image.review_status !== "approved" && !privileged)
        throw imageNotFound();
      return {
        contentType: image.contentType,
        data: image.data,
        isPublic:
          a.status === "running" &&
          a.hidden_at === null &&
          image.review_status === "approved",
      };
    },

    // هر تصویر مستقل بررسی می‌شود: فهرست سیاه، بعد مدل (اختیاری)، وگرنه بررسی مدیر
    async addImage(id: number, seller: PublicUser, data: Buffer) {
      const auction = await mustOwn(id, seller);
      const type = detectImageType(data);
      if (!type)
        throw new AppError(415, "INVALID_IMAGE", messages.invalidImage);
      if ((await repo.listImages(id)).length >= MAX_IMAGES)
        throw tooManyImages();

      const hash = hashImage(data);
      const decision = await imageModerator.check({
        contentType: type,
        data,
        hash,
      });
      if (decision.blocked)
        throw new AppError(422, "IMAGE_BLOCKED", messages.imageBlocked);

      const status: ImageReviewStatus =
        decision.outcome === "approved"
          ? "approved"
          : decision.outcome === "rejected"
            ? "rejected"
            : "pending";
      const position = await repo.addImage(
        id,
        {
          contentType: type,
          data,
          hash,
          status,
          reason: status === "approved" ? null : decision.reason,
        },
        MAX_IMAGES,
      );
      if (position === undefined) throw tooManyImages();

      if (status === "rejected") {
        await notifier.notify({
          userId: seller.id,
          ...templates.imageRejected({
            auctionId: id,
            title: auction.title,
            reason: decision.reason,
          }),
        });
      }
      return { position, status };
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

    async remove(id: number, seller: PublicUser): Promise<void> {
      const a = await mustOwn(id, seller);
      if (a.bid_count > 0)
        throw new AppError(409, "AUCTION_HAS_BIDS", messages.auctionHasBids);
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
      if (a.status !== "pending_review" && a.status !== "rejected")
        throw invalidState();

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

    // برداشتن مزایده‌ی در جریان (حتی با پیشنهاد)، برای محتوای ممنوع که بعد از انتشار پیدا شده
    async adminRemove(
      id: number,
      admin: PublicUser,
      reason: string,
    ): Promise<AuctionSummary> {
      const a = await mustFind(id);
      if (a.status !== "running") throw invalidState();
      const bidders = await repo.listBidderIds(id);
      if (!(await repo.adminRemove(id, reason, admin.id, now())))
        throw invalidState();

      await auditor.record({
        actorId: admin.id,
        action: "auction.remove",
        targetType: "auction",
        targetId: id,
        detail: reason,
      });
      await notifier.notify({
        userId: a.seller_id,
        ...templates.auctionRemoved({ title: a.title, reason }),
      });
      for (const userId of bidders) {
        if (userId !== a.seller_id) {
          await notifier.notify({
            userId,
            ...templates.auctionCancelled({ title: a.title }),
          });
        }
      }
      return toSummary(await mustFind(id));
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

    async create(
      seller: PublicUser,
      input: CreateAuctionInput,
    ): Promise<AuctionSummary> {
      const { record, outcome, decision } = await evaluate(input);
      const id = await repo.insertAuction({ sellerId: seller.id, ...record });
      await tellSeller(seller.id, id, input.title, outcome, decision.reason);
      return toSummary(await mustFind(id));
    },

    // مزایده‌ی ردشده پس از اصلاح دوباره بررسی می‌شود؛ مزایده‌ی در جریان با قواعد ویرایش زنده تغییر می‌کند
    async update(
      id: number,
      seller: PublicUser,
      input: CreateAuctionInput,
    ): Promise<AuctionSummary> {
      const current = await mustOwn(id, seller);
      if (current.status === "running") return editRunning(current, input);
      if (current.status !== "rejected") throw invalidState();

      const { record, outcome, decision } = await evaluate(input);
      if (!(await repo.updateRejected(id, record))) throw invalidState();
      await tellSeller(seller.id, id, input.title, outcome, decision.reason);
      return toSummary(await mustFind(id));
    },
  };
};

export type AuctionsService = ReturnType<typeof createAuctionsService>;
