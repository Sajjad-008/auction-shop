import type { SettlementStatus } from "../../types";

export const settlementStatusMeta: Record<
  SettlementStatus,
  { label: string; cls: string }
> = {
  awaiting_payment: {
    label: "در انتظار پرداخت",
    cls: "bg-danger-soft text-danger",
  },
  paid: { label: "پرداخت‌شده", cls: "bg-success-soft text-success" },
  shipped: { label: "ارسال‌شده", cls: "bg-primary-soft text-primary" },
  completed: { label: "تکمیل‌شده", cls: "bg-success-soft text-success" },
  defaulted: { label: "مهلت پرداخت تمام شد", cls: "bg-line text-muted" },
};
