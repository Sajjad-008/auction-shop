import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { createTicket, uploadTicketImage } from "../api/tickets";
import { ApiError } from "../api/client";
import AttachmentPicker from "../components/ui/AttachmentPicker";
import { ticketCategories } from "../data/ticketCategories";
import { dataUrlToBlob } from "../utils/image";
import type { TicketCategoryKey } from "../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";
const inputClass =
  "w-full rounded-xl border bg-bg px-4 py-3 outline-none focus:border-primary";

export default function NewTicket() {
  const navigate = useNavigate();
  const [category, setCategory] = useState<TicketCategoryKey>("technical");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [serverFields, setServerFields] = useState<Record<string, string>>({});

  const errors: Record<string, string> = {};
  if (title.trim().length < 5 || title.trim().length > 120)
    errors.title = "عنوان باید بین ۵ تا ۱۲۰ حرف باشد.";
  if (message.trim().length < 10 || message.trim().length > 2000) {
    errors.message = "متن پیام باید بین ۱۰ تا ۲۰۰۰ حرف باشد.";
  }
  const fieldError = (name: string) =>
    (submitted ? errors[name] : undefined) ?? serverFields[name];

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setFormError("");
    if (busy || Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      const { ticket, messageId } = await createTicket({
        category,
        title: title.trim(),
        message: message.trim(),
      });
      for (const image of images) {
        await uploadTicketImage(ticket.id, messageId, dataUrlToBlob(image));
      }
      navigate(`/support/${ticket.id}`);
    } catch (error) {
      if (error instanceof ApiError && error.fields)
        setServerFields(error.fields);
      setFormError(error instanceof ApiError ? error.message : GENERIC_ERROR);
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-line bg-surface p-5"
    >
      <div className="space-y-1.5">
        <label htmlFor="category" className="block text-sm font-medium">
          موضوع
        </label>
        <select
          id="category"
          value={category}
          onChange={(e) => setCategory(e.target.value as TicketCategoryKey)}
          className={`${inputClass} border-line`}
        >
          {ticketCategories.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="title" className="block text-sm font-medium">
          عنوان
        </label>
        <input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={`${inputClass} ${fieldError("title") ? "border-danger" : "border-line"}`}
        />
        {fieldError("title") && (
          <p role="alert" className="text-sm font-medium text-danger">
            {fieldError("title")}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="message" className="block text-sm font-medium">
          شرح درخواست
        </label>
        <textarea
          id="message"
          rows={6}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={`${inputClass} ${fieldError("message") ? "border-danger" : "border-line"}`}
        />
        {fieldError("message") && (
          <p role="alert" className="text-sm font-medium text-danger">
            {fieldError("message")}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <span className="block text-sm font-medium">
          پیوست تصویر (اختیاری، حداکثر ۲ عدد)
        </span>
        <AttachmentPicker images={images} onChange={setImages} />
      </div>

      {formError && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        aria-busy={busy}
        className="w-full rounded-xl bg-btn py-3 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "در حال ارسال..." : "ارسال تیکت"}
      </button>
    </form>
  );
}
