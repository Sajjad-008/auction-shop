import { useState } from "react";
import { Link } from "react-router-dom";
import { listSupportTickets } from "../api/tickets";
import { ticketStatusMeta } from "../components/support/statusMeta";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import { ticketCategoryLabel } from "../data/ticketCategories";
import useApi from "../hooks/useApi";
import { timeAgo } from "../utils/auction";
import type { TicketStatus } from "../types";

const tabs: { key: "all" | TicketStatus; label: string }[] = [
  { key: "all", label: "همه" },
  { key: "open", label: "در انتظار پاسخ" },
  { key: "answered", label: "پاسخ داده‌شده" },
  { key: "closed", label: "بسته‌شده" },
];

export default function SupportDesk() {
  const { data, error, loading, reload } = useApi(
    (signal) => listSupportTickets(undefined, signal),
    [],
  );

  const [tab, setTab] = useState<"all" | TicketStatus>("all");

  if (loading && !data) return <Loading label="در حال دریافت تیکت‌ها..." />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];

  const count = (key: "all" | TicketStatus) =>
    key === "all" ? items.length : items.filter((t) => t.status === key).length;

  const list = tab === "all" ? items : items.filter((t) => t.status === tab);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              aria-pressed={tab === t.key}
              className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                tab === t.key
                  ? "border-transparent bg-primary-soft font-bold text-primary"
                  : "border-line bg-surface hover:bg-hover active:bg-primary-soft"
              }`}
            >
              {t.label} ({count(t.key).toLocaleString("fa-IR")})
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={reload}
          disabled={loading}
          aria-busy={loading}
          className="rounded-xl border border-line px-4 py-2 text-sm font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:opacity-60"
        >
          به‌روزرسانی
        </button>
      </div>

      {list.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
          تیکتی وجود ندارد.
        </p>
      ) : (
        list.map((t) => {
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
                  <span>{t.userName}</span> • {ticketCategoryLabel(t.category)}{" "}
                  • {timeAgo(t.updatedAt)}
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
