import { useState } from "react";
import type { FormEvent } from "react";
import { addTerm, deleteTerm, listTerms } from "../../api/moderationTerms";
import { ApiError } from "../../api/client";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import type { TermKind } from "../../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";
const inputClass =
  "w-full rounded-xl border border-line bg-bg px-4 py-2.5 outline-none focus:border-primary";

const kinds: { key: TermKind; label: string; hint: string }[] = [
  { key: "weapons", label: "سلاح و مهمات", hint: "رد خودکار" },
  { key: "drugs", label: "مواد مخدر", hint: "رد خودکار" },
  { key: "adult", label: "محتوای نامناسب", hint: "رد خودکار" },
  { key: "illegal", label: "کالای غیرقانونی", hint: "رد خودکار" },
  { key: "weak", label: "نیازمند بررسی مدیر", hint: "ارجاع به صف بررسی" },
];

export default function AdminModeration() {
  const { data, error, loading, reload } = useApi(
    (signal) => listTerms(signal),
    [],
  );
  const [kind, setKind] = useState<TermKind>("weak");
  const [term, setTerm] = useState("");
  const [confirming, setConfirming] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const terms = data ?? [];

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
      reload();
      return true;
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = term.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setMessage("عبارت باید بین ۲ تا ۶۰ حرف باشد.");
      return;
    }
    if (await run(() => addTerm(kind, trimmed))) setTerm("");
  };

  return (
    <div className="space-y-6">
      <p className="text-muted">
        عبارت‌های «رد خودکار» مزایده‌ی حاوی آن‌ها را بلافاصله رد می‌کنند و
        عبارت‌های «نیازمند بررسی» آن را به صف بررسی شما می‌فرستند. تغییرها
        حداکثر تا ۳۰ ثانیه بعد روی مزایده‌های تازه اعمال می‌شود.
      </p>

      <form
        onSubmit={submit}
        noValidate
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4"
      >
        <div className="space-y-1">
          <label htmlFor="term-kind" className="block text-sm font-medium">
            نوع
          </label>
          <select
            id="term-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as TermKind)}
            className={inputClass}
          >
            {kinds.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-48 flex-1 space-y-1">
          <label htmlFor="term-text" className="block text-sm font-medium">
            عبارت جدید
          </label>
          <input
            id="term-text"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className={inputClass}
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="rounded-xl bg-btn px-5 py-2.5 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
        >
          افزودن
        </button>
      </form>

      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      {kinds.map((k) => {
        const list = terms.filter((t) => t.kind === k.key);
        return (
          <section key={k.key} className="space-y-2">
            <h2 className="flex flex-wrap items-center gap-2 font-bold">
              {k.label}
              <span className="rounded-full bg-hover px-2.5 py-0.5 text-xs font-medium text-muted">
                {k.hint}
              </span>
              <span className="text-xs font-normal text-muted">
                ({list.length.toLocaleString("fa-IR")})
              </span>
            </h2>

            {list.length === 0 ? (
              <p className="text-sm text-muted">عبارتی ثبت نشده است.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {list.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm"
                  >
                    <span dir="auto">{t.term}</span>
                    {confirming === t.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void run(() => deleteTerm(t.id)).then(() =>
                              setConfirming(null),
                            )
                          }
                          disabled={busy}
                          className="rounded-lg bg-danger-soft px-2 py-0.5 text-xs font-bold text-danger transition-colors hover:bg-hover"
                        >
                          بله، حذف شود
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirming(null)}
                          className="text-xs text-muted hover:underline"
                        >
                          خیر
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        aria-label={`حذف عبارت ${t.term}`}
                        onClick={() => setConfirming(t.id)}
                        className="rounded-full px-1.5 text-muted transition-colors hover:bg-hover hover:text-danger"
                      >
                        ×
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
