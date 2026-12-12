import { formatToman, timeAgo } from "../../utils/auction";
import type { Bid } from "../../types";

export default function BidHistory({ bids }: { bids: Bid[] }) {
  if (bids.length === 0) {
    return <p className="text-sm text-muted">هنوز پیشنهادی ثبت نشده است.</p>;
  }

  return (
    <div className="space-y-2">
      {bids.map((b, i) => (
        <div
          key={`${b.at}-${i}`}
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            i === 0
              ? "border-transparent bg-primary-soft"
              : "border-line bg-surface"
          }`}
        >
          <span className="font-medium">
            {b.user}
            {b.mine && (
              <span className="ms-2 text-xs font-bold text-primary">(شما)</span>
            )}
          </span>
          <span className={`font-bold ${i === 0 ? "text-primary" : ""}`}>
            {formatToman(b.amount)}
          </span>
          <span className="text-xs text-muted">{timeAgo(b.at)}</span>
        </div>
      ))}
    </div>
  );
}
