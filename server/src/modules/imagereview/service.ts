import { AppError, messages } from "../../errors.js";
import { noopAuditor } from "../audit/auditor.js";
import type { Auditor } from "../audit/auditor.js";
import type { PublicUser } from "../identity/service.js";
import type { DecisionInput } from "../auctions/schemas.js";
import { noopNotifier } from "../notifications/notifier.js";
import type { Notifier } from "../notifications/notifier.js";
import { templates } from "../notifications/templates.js";
import type { ImageReviewRepository, ReviewImageRecord } from "./repository.js";

const toDto = (i: ReviewImageRecord) => ({
  id: i.id,
  auctionId: i.auction_id,
  auctionTitle: i.auction_title,
  sellerName: i.seller_name,
  position: i.position,
  status: i.review_status,
  reason: i.review_reason,
  url: `/api/v1/auctions/${i.auction_id}/images/${i.position}`,
});

export const createImageReviewService = (
  repo: ImageReviewRepository,
  options: { notifier?: Notifier; auditor?: Auditor; now?: () => Date } = {},
) => {
  const notifier = options.notifier ?? noopNotifier;
  const auditor = options.auditor ?? noopAuditor;
  const now = options.now ?? (() => new Date());

  return {
    async list(status: "pending" | "rejected") {
      return (await repo.list(status)).map(toDto);
    },

    async decide(admin: PublicUser, id: number, input: DecisionInput) {
      const image = await repo.findById(id);
      if (!image)
        throw new AppError(404, "IMAGE_NOT_FOUND", messages.imageNotFound);

      if (input.decision === "approve") {
        if (image.review_status === "approved")
          throw new AppError(409, "INVALID_STATE", messages.invalidState);

        await repo.approve(image, admin.id, now());

        await auditor.record({
          actorId: admin.id,
          action: "image.approve",
          targetType: "image",
          targetId: id,
        });
      } else {
        // مدیر می‌تواند رد خودکار AI را تأیید کند.
        // repo.reject علاوه بر ثبت تصمیم، hash تصویر را در فهرست سیاه قرار می‌دهد.
        const reason = input.reason ?? "";

        await repo.reject(image, reason, admin.id, now());

        await auditor.record({
          actorId: admin.id,
          action: "image.reject",
          targetType: "image",
          targetId: id,
          detail: reason,
        });

        await notifier.notify({
          userId: image.seller_id,
          ...templates.imageRejected({
            auctionId: image.auction_id,
            title: image.auction_title,
            reason,
          }),
        });
      }

      const updated = await repo.findById(id);
      if (!updated)
        throw new AppError(404, "IMAGE_NOT_FOUND", messages.imageNotFound);

      return toDto(updated);
    },
  };
};

export type ImageReviewService = ReturnType<typeof createImageReviewService>;
