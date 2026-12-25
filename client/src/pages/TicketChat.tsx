import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import {
  addTicketMessage,
  getTicket,
  setTicketStatus,
  uploadTicketImage,
} from "../api/tickets";
import { ApiError } from "../api/client";
import { ticketStatusMeta } from "../components/support/statusMeta";
import AttachmentPicker from "../components/ui/AttachmentPicker";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import { ticketCategoryLabel } from "../data/ticketCategories";
import useApi from "../hooks/useApi";
import useAppContext from "../hooks/useAppContext";
import { timeAgo } from "../utils/auction";
import { can } from "../utils/access";
import { dataUrlToBlob } from "../utils/image";

const POLL_MS = 20_000;
const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

export default function TicketChat() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAppContext();

  const { data, error, loading, reload } = useApi(
    (signal) => getTicket(id ?? "", signal),
    [id],
  );

  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const closedNow = data?.status === "closed";

  useEffect(() => {
    if (!data || closedNow) return;

    const timer = setInterval(reload, POLL_MS);

    return () => clearInterval(timer);
  }, [data, closedNow, reload]);

  if (loading && !data) {
    return <Loading label="در حال دریافت گفتگو..." />;
  }

  if (!data) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <div className="space-y-3 rounded-2xl border border-line bg-surface py-16 text-center">
          <p className="text-muted">این تیکت یافت نشد.</p>

          <Link
            to={can(user, "tickets.answer") ? "/desk" : "/support"}
            className="font-bold text-primary hover:underline"
          >
            بازگشت
          </Link>
        </div>
      );
    }

    return (
      <ErrorBlock error={error ?? new Error(GENERIC_ERROR)} onRetry={reload} />
    );
  }

  const isSupport = can(user, "tickets.answer");
  const closed = data.status === "closed";
  const meta = ticketStatusMeta[data.status];

  const fail = (e: unknown) =>
    setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");

    const trimmed = text.trim();

    if (trimmed.length < 2) {
      setMessage("متن پیام را وارد کنید.");
      return;
    }

    setBusy(true);

    try {
      const sent = await addTicketMessage(data.id, trimmed);

      for (const image of images) {
        await uploadTicketImage(data.id, sent.messageId, dataUrlToBlob(image));
      }

      setText("");
      setImages([]);
      reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (status: "open" | "closed") => {
    setBusy(true);
    setMessage("");

    try {
      await setTicketStatus(data.id, status);
      reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="space-y-2 rounded-2xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-bold">{data.title}</h2>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${meta.cls}`}
          >
            {meta.label}
          </span>
        </div>

        <p className="text-sm text-muted">
          {ticketCategoryLabel(data.category)}
          {isSupport && data.userName && (
            <>
              {" • "}
              <span>{data.userName}</span>
            </>
          )}
          {" • "}
          {timeAgo(data.createdAt)}
        </p>
      </div>

      <div className="space-y-3">
        {data.messages.map((m) => {
          const mine = isSupport ? m.fromSupport : !m.fromSupport;

          const author = mine
            ? "شما"
            : m.fromSupport
              ? "پشتیبان"
              : m.authorName;

          return (
            <div
              key={m.id}
              className={`flex ${mine ? "justify-start" : "justify-end"}`}
            >
              <div
                className={`max-w-[85%] space-y-2 rounded-2xl p-4 ${
                  mine ? "bg-primary-soft" : "border border-line bg-surface"
                }`}
              >
                <p className="text-xs font-bold text-muted">
                  <span>{author}</span>
                  {" • "}
                  {timeAgo(m.at)}
                </p>

                <p className="whitespace-pre-line leading-7">{m.text}</p>

                {m.images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {m.images.map((src, index) => (
                      <a key={src} href={src} target="_blank" rel="noreferrer">
                        <img
                          src={src}
                          alt={`پیوست ${(index + 1).toLocaleString("fa-IR")}`}
                          className="h-24 rounded-lg object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      {closed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm text-muted">این تیکت بسته شده است.</p>

          {!isSupport && (
            <button
              type="button"
              onClick={() => void changeStatus("open")}
              disabled={busy}
              aria-busy={busy}
              className="rounded-xl border border-line px-4 py-2 font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:opacity-60"
            >
              باز کردن دوباره
            </button>
          )}
        </div>
      ) : (
        <form
          onSubmit={send}
          noValidate
          className="space-y-3 rounded-2xl border border-line bg-surface p-4"
        >
          <label htmlFor="reply" className="block text-sm font-medium">
            {isSupport ? "پاسخ به کاربر" : "پیام شما"}
          </label>

          <textarea
            id="reply"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-xl border border-line bg-bg px-4 py-3 outline-none focus:border-primary"
          />

          <AttachmentPicker images={images} onChange={setImages} />

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="rounded-xl bg-btn px-5 py-2 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
            >
              {busy ? "در حال ارسال..." : "ارسال"}
            </button>

            <button
              type="button"
              onClick={() => void changeStatus("closed")}
              disabled={busy}
              className="rounded-xl border border-line px-5 py-2 font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:opacity-60"
            >
              بستن تیکت
            </button>
          </div>
        </form>
      )}

      <Link
        to={isSupport ? "/desk" : "/support"}
        className="inline-block text-sm font-bold text-primary hover:underline"
      >
        {isSupport ? "بازگشت به صندوق پشتیبانی" : "بازگشت به تیکت‌ها"}
      </Link>
    </div>
  );
}
