import { useState } from "react";
import { listUsers, reactivateUser, suspendUser } from "../../api/adminUsers";
import { ApiError } from "../../api/client";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import useDebouncedValue from "../../hooks/useDebouncedValue";
import { timeAgo } from "../../utils/auction";
import { roleLabels } from "../../utils/paths";
import type { Role } from "../../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";
const inputClass =
  "rounded-xl border border-line bg-bg px-3 py-2 outline-none focus:border-primary";
const smallBtn =
  "rounded-xl border border-line px-4 py-2 text-sm font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-50";

export default function AdminUsers() {
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"" | Role>("");
  const [status, setStatus] = useState<"" | "active" | "suspended">("");
  const [page, setPage] = useState(1);
  const [suspending, setSuspending] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const search = useDebouncedValue(q.trim(), 300);
  const { data, error, loading, reload } = useApi(
    (signal) =>
      listUsers(
        {
          q: search,
          role: role || undefined,
          status: status || undefined,
          page,
        },
        signal,
      ),
    [search, role, status, page],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data?.items ?? [];
  const pages = Math.max(
    1,
    Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 20)),
  );

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setSuspending(null);
      setReason("");
      reload();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const submitSuspend = (id: number) => {
    if (reason.trim().length < 3) {
      setMessage("دلیل مسدودسازی را بنویسید.");
      return;
    }
    void run(() => suspendUser(id, reason.trim()));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-3">
        <div className="min-w-48 flex-1 space-y-1">
          <label htmlFor="user-search" className="block text-sm font-medium">
            جستجوی کاربر
          </label>
          <input
            id="user-search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="نام یا ایمیل..."
            className={`${inputClass} w-full`}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="user-role" className="block text-sm font-medium">
            نقش
          </label>
          <select
            id="user-role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as "" | Role);
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="">همه</option>
            {(Object.keys(roleLabels) as Role[]).map((r) => (
              <option key={r} value={r}>
                {roleLabels[r]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="user-status" className="block text-sm font-medium">
            وضعیت
          </label>
          <select
            id="user-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as "" | "active" | "suspended");
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="">همه</option>
            <option value="active">فعال</option>
            <option value="suspended">مسدود</option>
          </select>
        </div>
      </div>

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
          کاربری پیدا نشد.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((u) => (
            <article
              key={u.id}
              className="space-y-3 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold">{u.name}</p>
                  <p className="text-sm text-muted" dir="ltr">
                    {u.email}
                  </p>
                  <p className="text-xs text-muted">
                    عضویت: {timeAgo(u.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-hover px-3 py-1 text-xs font-medium text-muted">
                    {roleLabels[u.role]}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${u.status === "active" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}
                  >
                    {u.status === "active" ? "فعال" : "مسدود"}
                  </span>
                  {u.status === "suspended" ? (
                    <button
                      type="button"
                      aria-label={`فعال‌سازی ${u.name}`}
                      onClick={() => void run(() => reactivateUser(u.id))}
                      disabled={busy}
                      aria-busy={busy}
                      className={smallBtn}
                    >
                      فعال‌سازی
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`مسدود کردن ${u.name}`}
                      onClick={() => {
                        setSuspending(u.id);
                        setReason("");
                        setMessage("");
                      }}
                      disabled={busy || u.role === "admin"}
                      className={`${smallBtn} text-danger`}
                    >
                      مسدود کردن
                    </button>
                  )}
                </div>
              </div>

              {suspending === u.id && (
                <div className="space-y-2 rounded-xl border border-line bg-bg p-3">
                  <label
                    htmlFor={`reason-${u.id}`}
                    className="block text-sm font-medium"
                  >
                    دلیل مسدودسازی
                  </label>
                  <textarea
                    id={`reason-${u.id}`}
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-4 py-3 outline-none focus:border-primary"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => submitSuspend(u.id)}
                      disabled={busy}
                      aria-busy={busy}
                      className="rounded-xl bg-btn px-5 py-2 text-sm font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
                    >
                      ثبت مسدودسازی
                    </button>
                    <button
                      type="button"
                      onClick={() => setSuspending(null)}
                      className={smallBtn}
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              )}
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
