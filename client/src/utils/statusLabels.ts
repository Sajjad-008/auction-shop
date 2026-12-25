import type { CountItem } from "../types";

export const auctionStatusLabels: Record<string, string> = {
  running: "در جریان",
  pending_review: "در انتظار بررسی",
  rejected: "ردشده",
};

export const orderStatusLabels: Record<string, string> = {
  awaiting_payment: "در انتظار پرداخت",
  paid: "پرداخت‌شده",
  shipped: "ارسال‌شده",
  completed: "تکمیل‌شده",
  defaulted: "پرداخت‌نشده",
};

export const labelOf = (map: Record<string, string>, key: string): string =>
  map[key] ?? key;

export const countOf = (items: CountItem[], key: string): number =>
  items.find((item) => item.key === key)?.n ?? 0;
