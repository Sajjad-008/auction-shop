import type { TicketStatus } from "../../types";

export const ticketStatusMeta: Record<
  TicketStatus,
  { label: string; cls: string }
> = {
  open: { label: "در انتظار پاسخ", cls: "bg-primary-soft text-primary" },
  answered: { label: "پاسخ داده شد", cls: "bg-success-soft text-success" },
  closed: { label: "بسته شده", cls: "bg-line text-muted" },
};
