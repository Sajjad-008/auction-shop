import { listAudit } from "../../api/audit";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import { timeAgo } from "../../utils/auction";

const actionLabels: Record<string, string> = {
  "user.suspend": "مسدود کردن کاربر",
  "user.reactivate": "فعال‌سازی کاربر",
  "penalty.waive": "بخشودن جریمه",
  "auction.approve": "تأیید مزایده",
  "auction.reject": "رد مزایده",
};

const targetLabels: Record<string, string> = {
  user: "کاربر",
  penalty: "جریمه",
  auction: "مزایده",
};

export default function AdminAudit() {
  const { data, error, loading, reload } = useApi(
    (signal) => listAudit(signal),
    [],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">آخرین ۱۰۰ اقدام مدیریتی، از جدید به قدیم.</p>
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

      {items.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
          هنوز موردی ثبت نشده است.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((entry) => (
            <li
              key={entry.id}
              className="space-y-1 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">
                  {actionLabels[entry.action] ?? entry.action}
                </p>
                <p className="text-xs text-muted">{timeAgo(entry.at)}</p>
              </div>
              <p className="text-sm text-muted">
                {entry.actorName} •{" "}
                {targetLabels[entry.targetType] ?? entry.targetType}
                {entry.targetId !== null
                  ? ` شماره‌ی ${entry.targetId.toLocaleString("fa-IR")}`
                  : ""}
              </p>
              {entry.detail && (
                <p className="text-sm leading-7">{entry.detail}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
