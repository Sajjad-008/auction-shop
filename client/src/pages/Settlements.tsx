import { Link } from "react-router-dom";
import { listMySettlements } from "../api/settlements";
import CountdownTimer from "../components/auction/CountdownTimer";
import { settlementStatusMeta } from "../components/settlement/statusMeta";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import { formatToman } from "../utils/auction";

export default function Settlements() {
  const { data, error, loading, reload } = useApi(
    (signal) => listMySettlements(signal),
    [],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];
  if (items.length === 0) {
    return (
      <div className="space-y-3 rounded-2xl border border-line bg-surface py-16 text-center">
        <p className="text-muted">هنوز در مزایده‌ای برنده نشده‌اید.</p>
        <Link to="/auctions" className="font-bold text-primary hover:underline">
          مشاهده‌ی مزایده‌ها
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-muted">
        برای هر مزایده‌ای که برنده شده‌اید، تا پایان مهلت باید نشانی ارسال را
        ثبت کنید و هزینه را پرداخت کنید.
      </p>
      {items.map((s) => {
        const meta = settlementStatusMeta[s.status];
        return (
          <Link
            key={s.id}
            to={`/settlements/${s.id}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 transition-colors hover:bg-hover"
          >
            <div className="space-y-1">
              <p className="font-bold">{s.auctionTitle}</p>
              <p className="text-sm text-muted">
                مبلغ: {formatToman(s.amount)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${meta.cls}`}
              >
                {meta.label}
              </span>
              {s.status === "awaiting_payment" && (
                <CountdownTimer endAt={s.dueAt} />
              )}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
