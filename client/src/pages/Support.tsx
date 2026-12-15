import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { listMyTickets } from "../api/tickets";
import { ticketStatusMeta } from "../components/support/statusMeta";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import { ticketCategoryLabel } from "../data/ticketCategories";
import useApi from "../hooks/useApi";
import { timeAgo } from "../utils/auction";

export default function Support() {
  const { data, error, loading, reload } = useApi(
    (signal) => listMyTickets(signal),
    [],
  );

  if (loading && !data) return <Loading label="در حال دریافت تیکت‌ها..." />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">
          درخواست‌های شما را کارشناسان پشتیبانی پاسخ می‌دهند. مدیر سامانه در
          پاسخ‌گویی دخالتی ندارد.
        </p>
        <Link
          to="/support/new"
          className="flex items-center gap-2 rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
        >
          <Plus size={18} />
          تیکت جدید
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
          هنوز تیکتی ثبت نکرده‌اید.
        </p>
      ) : (
        items.map((t) => {
          const meta = ticketStatusMeta[t.status];
          return (
            <Link
              key={t.id}
              to={`/support/${t.id}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 transition-colors hover:bg-hover"
            >
              <div className="space-y-1">
                <p className="font-bold">{t.title}</p>
                <p className="text-sm text-muted">
                  {ticketCategoryLabel(t.category)} • {timeAgo(t.updatedAt)}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${meta.cls}`}
              >
                {meta.label}
              </span>
            </Link>
          );
        })
      )}
    </div>
  );
}
