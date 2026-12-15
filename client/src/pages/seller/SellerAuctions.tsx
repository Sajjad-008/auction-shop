import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import SellerAuctionRow from "../../components/seller/SellerAuctionRow";
import useSellerAuctions from "../../hooks/useSellerAuctions";
import { isEnded } from "../../utils/auction";
import type { SellerAuction } from "../../types";

const tabs: {
  key: string;
  label: string;
  test: (a: SellerAuction) => boolean;
}[] = [
  { key: "all", label: "همه", test: () => true },
  {
    key: "running",
    label: "در جریان",
    test: (a) => a.status === "running" && !isEnded(a),
  },
  {
    key: "waiting",
    label: "در انتظار بررسی",
    test: (a) => a.status === "pending_review",
  },
  { key: "rejected", label: "ردشده", test: (a) => a.status === "rejected" },
  {
    key: "ended",
    label: "پایان‌یافته",
    test: (a) => a.status === "running" && isEnded(a),
  },
];

export default function SellerAuctions() {
  const { data, error, loading, reload, remove, deleteError, deletingId } =
    useSellerAuctions();

  const [tab, setTab] = useState("all");

  const notice = (useLocation().state as { notice?: string } | null)?.notice;

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];
  const list = items.filter(tabs.find((t) => t.key === tab)!.test);

  return (
    <div className="space-y-4">
      {notice && (
        <p
          role="status"
          className="rounded-xl bg-primary-soft px-4 py-3 text-sm font-medium text-primary"
        >
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              aria-pressed={tab === t.key}
              className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                tab === t.key
                  ? "border-transparent bg-primary-soft font-bold text-primary"
                  : "border-line bg-surface hover:bg-hover active:bg-primary-soft"
              }`}
            >
              {t.label} ({items.filter(t.test).length.toLocaleString("fa-IR")})
            </button>
          ))}
        </div>

        <Link
          to="/seller/new"
          className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
        >
          ساخت مزایده‌ی جدید
        </Link>
      </div>

      {deleteError && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {deleteError}
        </p>
      )}

      {list.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
          مزایده‌ای در این بخش نیست.
        </p>
      ) : (
        <div className="space-y-3">
          {list.map((a) => (
            <SellerAuctionRow
              key={a.id}
              auction={a}
              onDelete={remove}
              deleting={deletingId === a.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
