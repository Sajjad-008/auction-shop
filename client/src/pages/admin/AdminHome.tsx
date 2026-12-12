import { useState } from "react";
import { Link } from "react-router-dom";
import { decide, listPending } from "../../api/auctions";
import { ApiError } from "../../api/client";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import { categories } from "../../data/categories";
import useApi from "../../hooks/useApi";
import { timeAgo } from "../../utils/auction";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

export default function AdminHome() {
  const { data, error, loading, reload } = useApi(
    (signal) => listPending(signal),
    [],
  );
  const [busy, setBusy] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];

  const act = async (
    id: number,
    payload: { decision: "approve" | "reject"; reason?: string },
  ) => {
    setBusy(id);
    setMessage("");
    try {
      await decide(id, payload);
      setRejecting(null);
      setReason("");
      reload();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(null);
    }
  };

  const reject = (id: number) => {
    if (reason.trim().length < 3) {
      setMessage("برای رد کردن، دلیل را بنویسید.");
      return;
    }
    void act(id, { decision: "reject", reason: reason.trim() });
  };

  return (
    <div className="space-y-4">
      <p className="text-muted">
        مزایده‌هایی که بررسی خودکار آن‌ها را به شما ارجاع داده است. با تأیید،
        مزایده منتشر و شمارش زمان آن شروع می‌شود.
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
          مزایده‌ای در انتظار بررسی نیست.
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article
              key={item.id}
              className="space-y-3 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold">{item.title}</h2>
                  <p className="text-sm text-muted">
                    فروشنده: {item.sellerName} •{" "}
                    {categories.find((c) => c.key === item.category)?.label ??
                      "سایر"}{" "}
                    • {timeAgo(item.createdAt)}
                  </p>
                </div>
                <Link
                  to={`/auction/${item.id}`}
                  className="text-sm font-bold text-primary hover:underline"
                >
                  مشاهده‌ی کامل
                </Link>
              </div>

              <p className="line-clamp-4 whitespace-pre-line text-sm leading-7">
                {item.description}
              </p>

              {rejecting === item.id ? (
                <div className="space-y-2">
                  <label
                    htmlFor={`reason-${item.id}`}
                    className="block text-sm font-medium"
                  >
                    دلیل رد
                  </label>
                  <textarea
                    id={`reason-${item.id}`}
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full rounded-xl border border-line bg-bg px-4 py-3 outline-none focus:border-primary"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => reject(item.id)}
                      disabled={busy === item.id}
                      className="rounded-xl bg-danger-soft px-4 py-2 font-bold text-danger transition-colors enabled:hover:bg-hover disabled:opacity-60"
                    >
                      ثبت رد
                    </button>
                    <button
                      onClick={() => {
                        setRejecting(null);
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
                <div className="flex gap-2">
                  <button
                    onClick={() => void act(item.id, { decision: "approve" })}
                    disabled={busy === item.id}
                    className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
                  >
                    {busy === item.id ? "در حال ثبت..." : "تأیید و انتشار"}
                  </button>
                  <button
                    onClick={() => {
                      setRejecting(item.id);
                      setMessage("");
                    }}
                    disabled={busy === item.id}
                    className="rounded-xl border border-line px-4 py-2 font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:opacity-60"
                  >
                    رد کردن
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
