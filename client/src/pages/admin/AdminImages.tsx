import { useState } from "react";
import { Link } from "react-router-dom";
import {
  decideImage,
  listAdminImages,
  removeAuction,
} from "../../api/adminImages";
import { ApiError } from "../../api/client";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";
const smallBtn =
  "rounded-xl border border-line px-4 py-2 text-sm font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-50";

type Tab = "pending" | "rejected";
type Panel = {
  id: number;
  auctionId: number;
  kind: "reject" | "remove";
} | null;

const tabs: { key: Tab; label: string }[] = [
  { key: "pending", label: "در انتظار بررسی" },
  { key: "rejected", label: "رد‌شده" },
];

export default function AdminImages() {
  const [tab, setTab] = useState<Tab>("pending");
  const { data, error, loading, reload } = useApi(
    (signal) => listAdminImages(tab, signal),
    [tab],
  );
  const [panel, setPanel] = useState<Panel>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setPanel(null);
      setReason("");
      reload();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const submitPanel = () => {
    if (!panel) return;
    if (reason.trim().length < 3) {
      setMessage("دلیل را بنویسید.");
      return;
    }
    if (panel.kind === "reject") {
      void run(() =>
        decideImage(panel.id, { decision: "reject", reason: reason.trim() }),
      );
    } else {
      void run(() => removeAuction(panel.auctionId, reason.trim()));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              setPanel(null);
              setMessage("");
            }}
            aria-pressed={tab === t.key}
            className={`rounded-full border px-4 py-2 text-sm transition-colors ${
              tab === t.key
                ? "border-transparent bg-primary-soft font-bold text-primary"
                : "border-line bg-surface hover:bg-hover active:bg-primary-soft"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p className="text-sm text-muted">
        {tab === "pending"
          ? "تصویرهای تازه تا تأیید شما برای دیگران نمایش داده نمی‌شوند. رد کردن یک تصویر، همان فایل را برای همیشه مسدود می‌کند."
          : "تصویرهایی که خودکار یا دستی رد شده‌اند. اگر اشتباه بوده، آن را تأیید کنید تا فایل از فهرست مسدود خارج شود."}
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
          تصویری برای بررسی نیست.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <article
              key={item.id}
              className="space-y-3 rounded-2xl border border-line bg-surface p-4"
            >
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="block overflow-hidden rounded-xl"
              >
                <img
                  src={item.url}
                  alt={`تصویر ${item.position.toLocaleString("fa-IR")} از ${item.auctionTitle}`}
                  className="h-56 w-full object-cover"
                />
              </a>

              <div>
                <p className="font-bold">{item.auctionTitle}</p>
                <p className="text-sm text-muted">
                  فروشنده: {item.sellerName} •{" "}
                  <Link
                    to={`/auction/${item.auctionId}`}
                    className="text-primary hover:underline"
                  >
                    مشاهده‌ی مزایده
                  </Link>
                </p>
                {item.reason && (
                  <p className="mt-1 text-sm text-danger">
                    دلیل رد: {item.reason}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void run(() =>
                      decideImage(item.id, { decision: "approve" }),
                    )
                  }
                  disabled={busy}
                  aria-busy={busy}
                  aria-label="تأیید تصویر"
                  className="rounded-xl bg-btn px-4 py-2 text-sm font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
                >
                  تأیید
                </button>
                {tab === "pending" && (
                  <button
                    type="button"
                    aria-label="رد تصویر"
                    onClick={() => {
                      setPanel({
                        id: item.id,
                        auctionId: item.auctionId,
                        kind: "reject",
                      });
                      setReason("");
                      setMessage("");
                    }}
                    disabled={busy}
                    className={`${smallBtn} text-danger`}
                  >
                    رد
                  </button>
                )}
                <button
                  type="button"
                  aria-label="حذف مزایده"
                  onClick={() => {
                    setPanel({
                      id: item.id,
                      auctionId: item.auctionId,
                      kind: "remove",
                    });
                    setReason("");
                    setMessage("");
                  }}
                  disabled={busy}
                  className={`${smallBtn} text-danger`}
                >
                  حذف مزایده
                </button>
              </div>

              {panel?.id === item.id && (
                <div className="space-y-2 rounded-xl border border-line bg-bg p-3">
                  <label
                    htmlFor={`reason-${item.id}`}
                    className="block text-sm font-medium"
                  >
                    دلیل
                  </label>
                  <textarea
                    id={`reason-${item.id}`}
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-4 py-3 outline-none focus:border-primary"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={submitPanel}
                      disabled={busy}
                      aria-busy={busy}
                      className="rounded-xl bg-btn px-5 py-2 text-sm font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
                    >
                      {panel.kind === "reject" ? "ثبت رد" : "ثبت حذف"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanel(null)}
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
    </div>
  );
}
