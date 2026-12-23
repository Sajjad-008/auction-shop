import type { ImageReviewStatus } from "../types";

const n = (value: number) => value.toLocaleString("fa-IR");

export const summarizeImageStatuses = (
  statuses: ImageReviewStatus[],
): string => {
  const pending = statuses.filter((s) => s === "pending").length;
  const rejected = statuses.filter((s) => s === "rejected").length;
  const parts: string[] = [];
  if (pending > 0) {
    parts.push(
      `${n(pending)} تصویر در انتظار بررسی مدیر است و تا تأیید برای دیگران نمایش داده نمی‌شود.`,
    );
  }
  if (rejected > 0)
    parts.push(`${n(rejected)} تصویر رد شده و نمایش داده نمی‌شود.`);
  return parts.join(" ");
};
