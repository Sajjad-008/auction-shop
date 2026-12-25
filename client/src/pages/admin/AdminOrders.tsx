import { useState } from "react";
import { Link } from "react-router-dom";
import { listAdminOrders } from "../../api/stats";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import { formatToman, timeAgo } from "../../utils/auction";
import { labelOf, orderStatusLabels } from "../../utils/statusLabels";

const inputClass =
  "rounded-xl border border-line bg-bg px-3 py-2 outline-none focus:border-primary";
const smallBtn =
  "rounded-xl border border-line px-4 py-2 text-sm font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-50";

export default function AdminOrders() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(
    (signal) => listAdminOrders({ status: status || undefined, page }, signal),
    [status, page],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data?.items ?? [];
  const pages = Math.max(
    1,
    Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 20)),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-3">
        <div className="space-y-1">
          <label htmlFor="order-status" className="block text-sm font-medium">
            وضعیت
          </label>
          <select
            id="order-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="">همه</option>
            {Object.entries(orderStatusLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <p className="text-sm text-muted">
          {(data?.total ?? 0).toLocaleString("fa-IR")} سفارش
        </p>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
          سفارشی پیدا نشد.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((o) => (
            <article
              key={o.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="min-w-0 space-y-1">
                <p className="font-bold">{o.title}</p>
                <p className="text-sm text-muted">
                  برنده: <span>{o.winnerName}</span> • فروشنده:{" "}
                  <span>{o.sellerName}</span> • دور{" "}
                  {o.round.toLocaleString("fa-IR")}
                </p>
                {o.dueAt && (
                  <p className="text-xs text-muted">مهلت: {timeAgo(o.dueAt)}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold">{formatToman(o.amount)}</span>
                <span className="rounded-full bg-hover px-3 py-1 text-xs font-medium text-muted">
                  {labelOf(orderStatusLabels, o.status)}
                </span>
                <Link
                  to={`/auction/${o.auctionId}`}
                  className="text-sm font-bold text-primary hover:underline"
                >
                  مشاهده‌ی مزایده
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 text-sm">
        <button
          type="button"
          aria-label="صفحه‌ی قبل"
          onClick={() => setPage((p) => p - 1)}
          disabled={page <= 1}
          className={smallBtn}
        >
          قبلی
        </button>
        <span className="text-muted">
          صفحه {page.toLocaleString("fa-IR")} از {pages.toLocaleString("fa-IR")}
        </span>
        <button
          type="button"
          aria-label="صفحه‌ی بعد"
          onClick={() => setPage((p) => p + 1)}
          disabled={page >= pages}
          className={smallBtn}
        >
          بعدی
        </button>
      </div>
    </div>
  );
}
