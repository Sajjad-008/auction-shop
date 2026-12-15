import { useState } from "react";
import {
  listAdminPenalties,
  listSuspendedUsers,
  reactivateUser,
  waivePenalty,
} from "../../api/penalties";
import { ApiError } from "../../api/client";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import { formatToman, timeAgo } from "../../utils/auction";
import type { PenaltyStatus } from "../../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

const statusLabel: Record<PenaltyStatus, string> = {
  unpaid: "پرداخت‌نشده",
  paid: "پرداخت‌شده",
  waived: "بخشوده‌شده",
};

export default function AdminPenalties() {
  const penalties = useApi((signal) => listAdminPenalties(signal), []);
  const suspended = useApi((signal) => listSuspendedUsers(signal), []);

  const [waiving, setWaiving] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (
    (penalties.loading && !penalties.data) ||
    (suspended.loading && !suspended.data)
  ) {
    return <Loading />;
  }

  if (penalties.error && !penalties.data) {
    return <ErrorBlock error={penalties.error} onRetry={penalties.reload} />;
  }

  const fines = penalties.data ?? [];
  const accounts = suspended.data ?? [];

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage("");

    try {
      await action();
      setWaiving(null);
      setReason("");
      penalties.reload();
      suspended.reload();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const submitWaive = (id: number) => {
    if (reason.trim().length < 3) {
      setMessage("دلیل بخشودگی را بنویسید.");
      return;
    }

    void run(() => waivePenalty(id, reason.trim()));
  };

  return (
    <div className="space-y-8">
      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">حساب‌های مسدودشده</h2>

        {accounts.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface py-8 text-center text-muted">
            حساب مسدودشده‌ای نیست.
          </p>
        ) : (
          accounts.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
            >
              <div>
                <p className="font-bold">{u.name}</p>

                <p className="text-sm text-muted" dir="ltr">
                  {u.email}
                </p>
              </div>

              <button
                onClick={() => void run(() => reactivateUser(u.id))}
                disabled={busy}
                aria-busy={busy}
                className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
              >
                فعال‌سازی
              </button>
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">جریمه‌ها</h2>

        {fines.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface py-8 text-center text-muted">
            جریمه‌ای ثبت نشده است.
          </p>
        ) : (
          fines.map((f) => (
            <article
              key={f.id}
              className="space-y-3 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold">{f.auctionTitle}</h3>

                  <p className="text-sm text-muted">
                    {f.userName} ({f.userEmail}) • {timeAgo(f.createdAt)}
                  </p>
                </div>

                <span className="rounded-full bg-line px-3 py-1 text-xs font-bold text-muted">
                  {statusLabel[f.status]}
                </span>
              </div>

              <p className="font-bold text-primary">
                {formatToman(f.amount)} ({f.ratePercent.toLocaleString("fa-IR")}
                ٪)
              </p>

              {f.waiveReason && (
                <p className="text-sm text-muted">
                  دلیل بخشودگی: {f.waiveReason}
                </p>
              )}

              {f.status === "unpaid" &&
                (waiving === f.id ? (
                  <div className="space-y-2">
                    <label
                      htmlFor={`reason-${f.id}`}
                      className="block text-sm font-medium"
                    >
                      دلیل بخشودگی
                    </label>

                    <textarea
                      id={`reason-${f.id}`}
                      rows={2}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full rounded-xl border border-line bg-bg px-4 py-3 outline-none focus:border-primary"
                    />

                    <div className="flex gap-2">
                      <button
                        onClick={() => submitWaive(f.id)}
                        disabled={busy}
                        aria-busy={busy}
                        className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
                      >
                        ثبت بخشودگی
                      </button>

                      <button
                        onClick={() => {
                          setWaiving(null);
                          setReason("");
                          setMessage("");
                        }}
                        className="rounded-xl border border-line px-4 py-2 transition-colors hover:bg-hover active:bg-primary-soft"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setWaiving(f.id);
                      setMessage("");
                    }}
                    className="rounded-xl border border-line px-4 py-2 font-medium transition-colors hover:bg-hover active:bg-primary-soft"
                  >
                    بخشودن
                  </button>
                ))}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
