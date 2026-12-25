import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import SellerAuctionRow from "../../components/seller/SellerAuctionRow";
import SellerStatsPanel from "../../components/seller/SellerStatsPanel";
import useSellerAuctions from "../../hooks/useSellerAuctions";
import { isEnded } from "../../utils/auction";

export default function SellerDashboard() {
  const { data, error, loading, reload, remove, deleteError, deletingId } =
    useSellerAuctions();

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];

  const running = items.filter(
    (a) => a.status === "running" && !isEnded(a),
  ).length;

  const waiting = items.filter((a) => a.status === "pending_review").length;
  const rejected = items.filter((a) => a.status === "rejected").length;
  const bids = items.reduce((sum, a) => sum + a.bidCount, 0);

  const stats = [
    { label: "همه‌ی مزایده‌ها", value: items.length },
    { label: "در جریان", value: running },
    { label: "در انتظار بررسی", value: waiting },
    { label: "ردشده", value: rejected },
    { label: "مجموع پیشنهادها", value: bids },
  ];

  return (
    <div className="space-y-6">
      <SellerStatsPanel />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stats.map((s) => (
          <div
            key={s.label}
            className="space-y-1 rounded-2xl border border-line bg-surface p-4"
          >
            <p className="text-sm text-muted">{s.label}</p>
            <p className="text-2xl font-bold text-primary">
              {s.value.toLocaleString("fa-IR")}
            </p>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">آخرین مزایده‌ها</h2>

        <Link
          to="/seller/new"
          className="flex items-center gap-2 rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
        >
          <Plus size={18} />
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

      {items.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
          هنوز مزایده‌ای نساخته‌اید.
        </p>
      ) : (
        <div className="space-y-3">
          {items.slice(0, 5).map((a) => (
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
