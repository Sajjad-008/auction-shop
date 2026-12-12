import type { Auction } from "../types";

export const getCurrentPrice = (a: Pick<Auction, "currentPrice">): number =>
  a.currentPrice;

export const isEnded = (
  a: Pick<Auction, "endAt">,
  now: number = Date.now(),
): boolean => a.endAt !== null && new Date(a.endAt).getTime() <= now;

export const formatToman = (n: number): string =>
  `${n.toLocaleString("fa-IR")} تومان`;

export const toEnglishDigits = (s: string): string =>
  s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");

export const timeAgo = (iso: string): string => {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "همین الان";
  if (min < 60) return `${min.toLocaleString("fa-IR")} دقیقه پیش`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours.toLocaleString("fa-IR")} ساعت پیش`;
  return `${Math.floor(hours / 24).toLocaleString("fa-IR")} روز پیش`;
};
