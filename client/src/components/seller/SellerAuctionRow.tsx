import { useState } from "react";
import { Link } from "react-router-dom";
import { Trash2 } from "lucide-react";
import AuctionImage from "../auction/AuctionImage";
import CountdownTimer from "../auction/CountdownTimer";
import { formatToman, getCurrentPrice, isEnded } from "../../utils/auction";
import type { SellerAuction } from "../../types";

interface Props {
  auction: SellerAuction;
  onDelete?: (id: number) => void;
  deleting?: boolean;
}

const reviewBadge = {
  pending_review: {
    label: "در انتظار بررسی مدیر",
    cls: "bg-primary-soft text-primary",
  },
  rejected: {
    label: "رد شده",
    cls: "bg-danger-soft text-danger",
  },
} as const;

export default function SellerAuctionRow({
  auction,
  onDelete,
  deleting = false,
}: Props) {
  const [confirming, setConfirming] = useState(false);

  const hasBids = auction.bidCount > 0;

  const badge =
    auction.status === "running" ? null : reviewBadge[auction.status];

  const ended = isEnded(auction);

  return (
    <div className="space-y-2 rounded-2xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-4">
        <Link
          to={`/auction/${auction.id}`}
          className="flex min-w-0 flex-1 items-center gap-4"
        >
          <AuctionImage
            src={auction.image}
            alt={auction.title}
            className="h-20 w-20 shrink-0 rounded-xl"
          />

          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate font-bold">{auction.title}</p>

            <p className="text-sm text-muted">
              {auction.categoryName} •{" "}
              {auction.bidCount.toLocaleString("fa-IR")} پیشنهاد
            </p>

            <p className="text-sm">
              قیمت فعلی: {formatToman(getCurrentPrice(auction))}
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          {badge && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${badge.cls}`}
            >
              {badge.label}
            </span>
          )}

          {auction.archived && (
            <span className="rounded-full bg-line px-3 py-1 text-xs font-bold text-muted">
              بایگانی‌شده
            </span>
          )}

          {auction.status === "running" && auction.endAt && (
            <CountdownTimer endAt={auction.endAt} />
          )}

          {onDelete &&
            (confirming ? (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted">حذف شود؟</span>

                <button
                  onClick={() => onDelete(auction.id)}
                  disabled={deleting}
                  aria-busy={deleting}
                  className="rounded-lg bg-danger-soft px-3 py-1.5 font-bold text-danger transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deleting ? "در حال حذف..." : "بله"}
                </button>

                <button
                  onClick={() => setConfirming(false)}
                  className="rounded-lg border border-line px-3 py-1.5 transition-colors hover:bg-hover active:bg-primary-soft"
                >
                  خیر
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirming(true)}
                disabled={hasBids}
                aria-label="حذف مزایده"
                title={
                  hasBids
                    ? "مزایده‌ای که پیشنهاد دارد حذف نمی‌شود"
                    : "حذف مزایده"
                }
                className="rounded-lg border border-line p-2 text-danger transition-colors enabled:hover:bg-danger-soft enabled:active:bg-danger-soft disabled:cursor-not-allowed disabled:text-muted"
              >
                <Trash2 size={18} />
              </button>
            ))}
        </div>
      </div>

      {auction.status === "rejected" && (
        <div className="space-y-2">
          <div className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            <p className="font-bold">دلیل رد مزایده:</p>
            <p className="mt-1">
              {auction.reviewReason || "این مزایده رد شده است."}
            </p>
          </div>

          <div className="flex justify-end">
            <Link
              to={`/seller/edit/${auction.id}`}
              className="inline-flex items-center justify-center rounded-xl bg-btn px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
            >
              ویرایش و ارسال دوباره
            </Link>
          </div>
        </div>
      )}

      {auction.status === "running" && !ended && (
        <div className="flex justify-end">
          <Link
            to={`/seller/edit/${auction.id}`}
            className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium transition-colors hover:bg-hover active:bg-primary-soft"
          >
            ویرایش مزایده
          </Link>
        </div>
      )}

      {auction.status === "running" && ended && (
        <p className="text-xs text-muted">این مزایده به پایان رسیده است.</p>
      )}
    </div>
  );
}
