import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { createAuction, uploadAuctionImage } from "../../api/auctions";
import { ApiError } from "../../api/client";

import AuctionCard from "../../components/auction/AuctionCard";
import CategoryPicker from "../../components/seller/CategoryPicker";

import useAppContext from "../../hooks/useAppContext";
import { useCategories } from "../../hooks/useCategories";

import { toEnglishDigits } from "../../utils/auction";
import { dataUrlToBlob, resizeImageFile } from "../../utils/image";
import { leafOptions } from "../../utils/categoryTree";

import type { Auction } from "../../types";

const durations = [
  { minutes: 10, label: "۱۰ دقیقه (برای آزمایش)" },
  { minutes: 60, label: "۱ ساعت" },
  { minutes: 360, label: "۶ ساعت" },
  { minutes: 1440, label: "۱ روز" },
  { minutes: 4320, label: "۳ روز" },
  { minutes: 10080, label: "۷ روز" },
];

const MAX_MONEY = 999_999_999_999;
const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

const inputClass =
  "w-full rounded-xl border bg-bg px-4 py-3 outline-none focus:border-primary";

interface Values {
  title: string;
  category: string;
  description: string;
  startPrice: string;
  bidStep: string;
  duration: number;
}

const validate = (v: Values): Record<string, string> => {
  const errors: Record<string, string> = {};

  const title = v.title.trim();
  const description = v.description.trim();

  const price = Number(v.startPrice || 0);
  const step = Number(v.bidStep || 0);

  if (title.length < 5 || title.length > 120) {
    errors.title = "عنوان باید بین ۵ تا ۱۲۰ حرف باشد.";
  }

  if (!v.category) {
    errors.category = "دسته‌بندی را انتخاب کنید.";
  }

  if (description.length < 20 || description.length > 2000) {
    errors.description = "توضیحات باید بین ۲۰ تا ۲۰۰۰ حرف باشد.";
  }

  if (price < 100_000 || price > MAX_MONEY) {
    errors.startPrice = "قیمت پایه باید حداقل ۱۰۰٬۰۰۰ تومان باشد.";
  }

  if (step < 10_000 || step > MAX_MONEY) {
    errors.bidStep = "گام پیشنهاد باید حداقل ۱۰٬۰۰۰ تومان باشد.";
  } else if (price > 0 && step > price) {
    errors.bidStep = "گام پیشنهاد نباید از قیمت پایه بیشتر باشد.";
  }

  return errors;
};

export default function NewAuction() {
  const { notify } = useAppContext();
  const navigate = useNavigate();

  // دریافت دسته‌بندی‌ها از API
  const { categories, reload: reloadCategories } = useCategories();

  const [mountedAt] = useState(() => Date.now());

  const [values, setValues] = useState<Values>({
    title: "",
    category: "",
    description: "",
    startPrice: "",
    bidStep: "",
    duration: 1440,
  });

  const [image, setImage] = useState<string | null>(null);
  const [imageError, setImageError] = useState("");

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [formError, setFormError] = useState("");

  const [serverFields, setServerFields] = useState<Record<string, string>>({});

  const errors = validate(values);

  const fieldError = (name: string): string | undefined =>
    (submitted ? errors[name] : undefined) ?? serverFields[name];

  const setField = (name: keyof Values, value: string | number) => {
    setValues((v) => ({ ...v, [name]: value }));

    setServerFields((f) => {
      if (!(name in f)) return f;

      const { [name]: _removed, ...rest } = f;

      return rest;
    });

    setFormError("");
  };

  const handleText =
    (name: keyof Values) =>
    (
      e: ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setField(name, e.target.value);

  const handleMoney =
    (name: "startPrice" | "bidStep") => (e: ChangeEvent<HTMLInputElement>) =>
      setField(name, toEnglishDigits(e.target.value).slice(0, 12));

  const handleImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    e.target.value = "";

    if (!file) return;

    setImageError("");

    try {
      setImage(await resizeImageFile(file));
    } catch (error) {
      setImage(null);

      setImageError(error instanceof Error ? error.message : GENERIC_ERROR);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setSubmitted(true);
    setFormError("");

    if (submitting || Object.keys(errors).length > 0) return;

    setSubmitting(true);

    try {
      const created = await createAuction({
        title: values.title.trim(),
        category: values.category,
        description: values.description.trim(),
        startPrice: Number(values.startPrice),
        bidStep: Number(values.bidStep),
        durationMinutes: values.duration,
      });

      // به‌روزرسانی دسته‌بندی‌ها پس از ثبت مزایده
      reloadCategories();

      let imageFailed = false;

      if (image) {
        try {
          await uploadAuctionImage(created.id, dataUrlToBlob(image));
        } catch {
          imageFailed = true;
        }
      }

      const outcome =
        created.status === "running"
          ? `مزایده‌ی «${created.title}» منتشر شد.`
          : created.status === "pending_review"
            ? `مزایده‌ی «${created.title}» برای بررسی مدیر ارسال شد.`
            : `مزایده‌ی «${created.title}» رد شد؛ دلیل را در «مزایده‌های من» ببینید.`;

      notify({
        type: "system",
        title: "نتیجه‌ی ثبت مزایده",
        text: imageFailed ? `${outcome} بارگذاری تصویر انجام نشد.` : outcome,
        link: "/seller/auctions",
      });

      navigate("/seller/auctions");
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        setServerFields(error.fields);
      }

      setFormError(error instanceof ApiError ? error.message : GENERIC_ERROR);
    } finally {
      setSubmitting(false);
    }
  };

  const price = Number(values.startPrice || 0);

  const preview: Auction = {
    id: 0,
    title: values.title.trim() || "عنوان مزایده",
    category: values.category,

    categoryName:
      leafOptions(categories).find((o) => o.slug === values.category)?.label ??
      "دسته‌بندی",

    image,

    startPrice: price,
    bidStep: Number(values.bidStep || 0),
    currentPrice: price,
    bidCount: 0,

    endAt: new Date(mountedAt + values.duration * 60_000).toISOString(),

    status: "running",
    createdAt: new Date(mountedAt).toISOString(),

    round: 1,
    archived: false,
  };

  const border = (name: string) =>
    fieldError(name) ? "border-danger" : "border-line";

  const showMoney = (v: string) => (v ? Number(v).toLocaleString("fa-IR") : "");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      >
        <div className="space-y-1.5">
          <label htmlFor="title" className="block text-sm font-medium">
            عنوان مزایده
          </label>

          <input
            id="title"
            value={values.title}
            onChange={handleText("title")}
            className={`${inputClass} ${border("title")}`}
          />

          {fieldError("title") && (
            <p role="alert" className="text-sm font-medium text-danger">
              {fieldError("title")}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="category" className="block text-sm font-medium">
            دسته‌بندی
          </label>

          <CategoryPicker
            id="category"
            value={values.category}
            onChange={(slug) => setField("category", slug)}
            invalid={Boolean(fieldError("category"))}
          />

          {fieldError("category") && (
            <p role="alert" className="text-sm font-medium text-danger">
              {fieldError("category")}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="description" className="block text-sm font-medium">
            توضیحات
          </label>

          <textarea
            id="description"
            rows={5}
            value={values.description}
            onChange={handleText("description")}
            className={`${inputClass} ${border("description")}`}
          />

          {fieldError("description") && (
            <p role="alert" className="text-sm font-medium text-danger">
              {fieldError("description")}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="startPrice" className="block text-sm font-medium">
              قیمت پایه (تومان)
            </label>

            <input
              id="startPrice"
              inputMode="numeric"
              value={showMoney(values.startPrice)}
              onChange={handleMoney("startPrice")}
              className={`${inputClass} ${border("startPrice")}`}
            />

            {fieldError("startPrice") && (
              <p role="alert" className="text-sm font-medium text-danger">
                {fieldError("startPrice")}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="bidStep" className="block text-sm font-medium">
              گام پیشنهاد (تومان)
            </label>

            <input
              id="bidStep"
              inputMode="numeric"
              value={showMoney(values.bidStep)}
              onChange={handleMoney("bidStep")}
              className={`${inputClass} ${border("bidStep")}`}
            />

            {fieldError("bidStep") && (
              <p role="alert" className="text-sm font-medium text-danger">
                {fieldError("bidStep")}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="duration" className="block text-sm font-medium">
            مدت مزایده
          </label>

          <select
            id="duration"
            value={values.duration}
            onChange={(e) => setField("duration", Number(e.target.value))}
            className={`${inputClass} border-line`}
          >
            {durations.map((d) => (
              <option key={d.minutes} value={d.minutes}>
                {d.label}
              </option>
            ))}
          </select>

          <p className="text-xs text-muted">
            شمارش زمان از لحظه‌ی انتشار شروع می‌شود، نه لحظه‌ی ثبت.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="image" className="block text-sm font-medium">
            تصویر کالا (اختیاری)
          </label>

          <input
            id="image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImage}
            className="block w-full text-sm"
          />

          {imageError && (
            <p role="alert" className="text-sm font-medium text-danger">
              {imageError}
            </p>
          )}

          {image && (
            <button
              type="button"
              onClick={() => setImage(null)}
              className="text-sm font-medium text-primary hover:underline"
            >
              حذف تصویر
            </button>
          )}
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
          disabled={submitting}
          className="w-full rounded-xl bg-btn py-3 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "در حال ثبت..." : "ثبت مزایده"}
        </button>
      </form>

      <aside className="h-fit space-y-3">
        <p className="text-sm font-bold text-muted">پیش‌نمایش کارت مزایده</p>

        <div className="pointer-events-none" aria-hidden="true">
          <AuctionCard auction={preview} />
        </div>
      </aside>
    </div>
  );
}
