import type { AuctionState } from "../../utils/auctionState";

interface StateMeta {
  label: string;
  hint: string;
  chip: string;
}

export const auctionStateMeta: Record<AuctionState, StateMeta> = {
  running: {
    label: "در حال رقابت",
    hint: "زمان کافی برای ثبت پیشنهاد باقی است.",
    chip: "bg-success-soft text-success",
  },
  "ending-soon": {
    label: "در آستانه‌ی پایان",
    hint: "کمتر از دو ساعت تا پایان مزایده مانده است.",
    chip: "bg-danger-soft text-danger",
  },
  ended: {
    label: "پایان‌یافته",
    hint: "مزایده بسته شده و پیشنهاد جدیدی پذیرفته نمی‌شود.",
    chip: "bg-line text-muted",
  },
};
