import { useState } from "react";
import { listSellerSettlements, shipSettlement } from "../../api/settlements";
import { ApiError } from "../../api/client";
import { settlementStatusMeta } from "../../components/settlement/statusMeta";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import { formatToman, timeAgo } from "../../utils/auction";
import type { SettlementStatus } from "../../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

const hint: Record<SettlementStatus, string> = {
  awaiting_payment:
    "منتظر پرداخت خریدار هستیم. تا پرداخت نشود، نشانی نمایش داده نمی‌شود.",
  paid: "پرداخت انجام شده است. کالا را ارسال کنید و سپس ارسال را ثبت کنید.",
  shipped: "ارسال ثبت شد. منتظر تأیید دریافت توسط خریدار هستیم.",
  completed: "این سفارش تکمیل شد.",
  defaulted: "خریدار در مهلت مقرر پرداخت نکرد.",
};

export default function SellerOrders() {
  const { data, error, loading, reload } = useApi(
    (signal) => listSellerSettlements(signal),
    [],
  );

  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  if (loading && !data) return <Loading />;

  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];

  const ship = async (id: number) => {
    setBusy(id);
    setMessage("");

    try {
      await shipSettlement(id);
      reload();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(null);
    }
  };

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
        هنوز مزایده‌ای از شما با برنده به پایان نرسیده است.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      {items.map((s) => {
        const meta = settlementStatusMeta[s.status];

        return (
          <article
            key={s.id}
            className="space-y-3 rounded-2xl border border-line bg-surface p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-bold">{s.auctionTitle}</h2>

                <p className="text-sm text-muted">
                  مبلغ: {formatToman(s.amount)} • {timeAgo(s.createdAt)}
                </p>
              </div>

              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${meta.cls}`}
              >
                {meta.label}
              </span>
            </div>

            <p className="text-sm text-muted">{hint[s.status]}</p>

            {s.address && (
              <div className="space-y-1 rounded-xl bg-primary-soft p-3 text-sm">
                <p className="font-bold">
                  {s.address.recipientName} • {s.address.phone}
                </p>

                <p>کد پستی: {s.address.postalCode}</p>

                <p className="leading-7">{s.address.address}</p>
              </div>
            )}

            {s.status === "paid" && (
              <button
                onClick={() => void ship(s.id)}
                disabled={busy === s.id}
                aria-busy={busy === s.id}
                className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
              >
                {busy === s.id ? "در حال ثبت..." : "ثبت ارسال کالا"}
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}
