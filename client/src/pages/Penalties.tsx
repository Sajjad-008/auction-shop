import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { listMyPenalties, startPenaltyPayment } from "../api/penalties";
import { ApiError } from "../api/client";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import { formatToman, timeAgo } from "../utils/auction";
import type { PenaltyStatus } from "../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

const statusMeta: Record<PenaltyStatus, { label: string; cls: string }> = {
  unpaid: { label: "پرداخت‌نشده", cls: "bg-danger-soft text-danger" },
  paid: { label: "پرداخت‌شده", cls: "bg-success-soft text-success" },
  waived: { label: "بخشوده‌شده", cls: "bg-line text-muted" },
};

export default function Penalties() {
  const navigate = useNavigate();

  const { data, error, loading, reload } = useApi(
    (signal) => listMyPenalties(signal),
    [],
  );

  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  if (loading && !data) return <Loading />;

  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];

  const pay = async (id: number) => {
    setBusy(id);
    setMessage("");

    try {
      const payment = await startPenaltyPayment(id);
      navigate(payment.paymentUrl);
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="rounded-2xl border border-line bg-surface p-4 text-sm leading-7 text-muted">
        اگر برنده‌ی مزایده تا پایان مهلت پرداخت نکند، جریمه‌ی ۱۰٪ مبلغ برد (و در
        دفعات بعد ۲۰٪) اعمال می‌شود و تا پرداخت آن امکان ثبت پیشنهاد وجود ندارد.
        این درگاه نمایشی است و پولی کم نمی‌شود.
      </p>

      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      {items.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
          جریمه‌ای ندارید.
        </p>
      ) : (
        items.map((p) => {
          const meta = statusMeta[p.status];

          return (
            <article
              key={p.id}
              className="space-y-3 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold">{p.auctionTitle}</h2>

                  <p className="text-sm text-muted">
                    جریمه‌ی عدم پرداخت ({p.ratePercent.toLocaleString("fa-IR")}
                    ٪) • {timeAgo(p.createdAt)}
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${meta.cls}`}
                >
                  {meta.label}
                </span>
              </div>

              <p className="text-lg font-bold text-primary">
                {formatToman(p.amount)}
              </p>

              {p.status === "waived" && p.waiveReason && (
                <p className="text-sm text-muted">
                  دلیل بخشودگی: {p.waiveReason}
                </p>
              )}

              {p.status === "unpaid" && (
                <button
                  onClick={() => void pay(p.id)}
                  disabled={busy === p.id}
                  aria-busy={busy === p.id}
                  className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
                >
                  {busy === p.id ? "لطفاً صبر کنید..." : "پرداخت جریمه"}
                </button>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
