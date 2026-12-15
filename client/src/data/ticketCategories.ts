import type { Option, TicketCategoryKey } from "../types";

export const ticketCategories: Option<TicketCategoryKey>[] = [
  { key: "technical", label: "مشکل فنی" },
  { key: "auction", label: "مزایده و پیشنهاد" },
  { key: "account", label: "حساب کاربری" },
  { key: "other", label: "سایر موارد" },
];

export const ticketCategoryLabel = (key: string): string =>
  ticketCategories.find((c) => c.key === key)?.label ?? "سایر موارد";
