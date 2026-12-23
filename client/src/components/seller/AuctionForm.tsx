import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  addAuctionImage,
  createAuction,
  deleteAuctionImage,
  updateAuction,
} from "../../api/auctions";
import { ApiError } from "../../api/client";
import AuctionCard from "../auction/AuctionCard";
import ImageGalleryUpload from "../ui/ImageGalleryUpload";
import CategoryPicker from "./CategoryPicker";
import { useCategories } from "../../hooks/useCategories";
import { toEnglishDigits } from "../../utils/auction";
import { leafOptions } from "../../utils/categoryTree";
import { dataUrlToBlob } from "../../utils/image";
import { summarizeImageStatuses } from "../../utils/imageNotice";
import { isServerImage, planImageChanges } from "../../utils/imagePlan";
import type { Auction, ImageReviewStatus } from "../../types";

export interface AuctionFormValues {
  title: string;
  category: string;
  description: string;
  startPrice: string;
  bidStep: string;
  duration: number;
}

interface Props {
  mode: "create" | "edit";
  kind?: "resubmit" | "live";
  auctionId?: number;
  bidCount?: number;
  initialValues?: AuctionFormValues;
  initialImages?: string[];
  initialImageStatuses?: ImageReviewStatus[];
}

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
  "w-full rounded-xl border bg-bg px-4 py-3 outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-60";
const emptyValues: AuctionFormValues = {
  title: "",
  category: "",
  description: "",
  startPrice: "",
  bidStep: "",
  duration: 1440,
};

const badgeLabels: Record<ImageReviewStatus, string | undefined> = {
  pending: "در انتظار بررسی",
  rejected: "رد شده",
  approved: undefined,
};

const validate = (v: AuctionFormValues): Record<string, string> => {
  const errors: Record<string, string> = {};
  const title = v.title.trim();
  const description = v.description.trim();
  const price = Number(v.startPrice || 0);
  const step = Number(v.bidStep || 0);

  if (title.length < 5 || title.length > 120)
    errors.title = "عنوان باید بین ۵ تا ۱۲۰ حرف باشد.";
  if (!v.category) errors.category = "دسته‌بندی را انتخاب کنید.";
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

export default function AuctionForm({
  mode,
  kind = "resubmit",
  auctionId,
  bidCount = 0,
  initialValues = emptyValues,
  initialImages = [],
  initialImageStatuses = [],
}: Props) {
  const navigate = useNavigate();
  const { categories, reload: reloadCategories } = useCategories();
  const [mountedAt] = useState(() => Date.now());
  const [values, setValues] = useState<AuctionFormValues>(initialValues);
  const [images, setImages] = useState<string[]>(initialImages);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [serverFields, setServerFields] = useState<Record<string, string>>({});

  const live = mode === "edit" && kind === "live";
  const lockTerms = live && bidCount > 0;

  const badges: Record<string, string> = {};
  initialImages.forEach((src, index) => {
    const label = badgeLabels[initialImageStatuses[index] ?? "approved"];
    if (label) badges[src] = label;
  });

  const errors = validate(values);
  const fieldError = (name: string): string | undefined =>
    (submitted ? errors[name] : undefined) ?? serverFields[name];

  const setField = (name: keyof AuctionFormValues, value: string | number) => {
    setValues((v) => ({ ...v, [name]: value }));
    setServerFields((f) => {
      if (!(name in f)) return f;
      const { [name]: _removed, ...rest } = f;
      return rest;
    });
    setFormError("");
  };

  const handleText =
    (name: keyof AuctionFormValues) =>
    (
      e: ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setField(name, e.target.value);

  const handleMoney =
    (name: "startPrice" | "bidStep") => (e: ChangeEvent<HTMLInputElement>) =>
      setField(name, toEnglishDigits(e.target.value).slice(0, 12));

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setFormError("");
    if (submitting || Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const input = {
        title: values.title.trim(),
        category: values.category,
        description: values.description.trim(),
        startPrice: Number(values.startPrice),
        bidStep: Number(values.bidStep),
        durationMinutes: values.duration,
      };
      const saved =
        mode === "edit" && auctionId !== undefined
          ? await updateAuction(auctionId, input)
          : await createAuction(input);

      // تصویرهای حذف‌شده از بالاترین جایگاه پاک می‌شوند و بعد تصویرهای تازه بارگذاری می‌شوند
      const plan = planImageChanges(initialImages, images);
      let failed = 0;
      const results: ImageReviewStatus[] = [];
      for (const position of plan.remove) {
        try {
          await deleteAuctionImage(saved.id, position);
        } catch {
          failed += 1;
        }
      }
      for (const image of plan.upload) {
        try {
          results.push(
            (await addAuctionImage(saved.id, dataUrlToBlob(image))).status,
          );
        } catch {
          failed += 1;
        }
      }
      reloadCategories();

      const outcome = live
        ? `تغییرات مزایده‌ی «${saved.title}» ذخیره شد.`
        : saved.status === "running"
          ? `مزایده‌ی «${saved.title}» منتشر شد.`
          : saved.status === "pending_review"
            ? `مزایده‌ی «${saved.title}» برای بررسی مدیر ارسال شد.`
            : `مزایده‌ی «${saved.title}» رد شد؛ دلیل را در همین فهرست ببینید.`;
      const parts = [outcome, summarizeImageStatuses(results)];
      if (failed > 0)
        parts.push(`تغییر ${failed.toLocaleString("fa-IR")} تصویر انجام نشد.`);
      navigate("/seller/auctions", {
        state: { notice: parts.filter(Boolean).join(" ") },
      });
    } catch (error) {
      if (error instanceof ApiError && error.fields)
        setServerFields(error.fields);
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
    image: images[0] ?? null,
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
  const errorText = (name: string) =>
    fieldError(name) && (
      <p role="alert" className="text-sm font-medium text-danger">
        {fieldError(name)}
      </p>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      >
        {mode === "edit" && !live && (
          <p className="rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary">
            پس از ارسال دوباره، مزایده دوباره بررسی می‌شود و در صورت تأیید،
            شمارش زمان از همان لحظه شروع می‌شود.
          </p>
        )}
        {live && (
          <p className="rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary">
            تغییرات بلافاصله اعمال می‌شود، اما متن جدید دوباره بررسی می‌شود. مدت
            و زمان پایان مزایده تغییر نمی‌کند.
            {lockTerms && " چون پیشنهاد ثبت شده، فقط توضیحات قابل ویرایش است."}
          </p>
        )}

        <div className="space-y-1.5">
          <label htmlFor="title" className="block text-sm font-medium">
            عنوان مزایده
          </label>
          <input
            id="title"
            value={values.title}
            disabled={lockTerms}
            onChange={handleText("title")}
            className={`${inputClass} ${border("title")}`}
          />
          {errorText("title")}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="category" className="block text-sm font-medium">
            دسته‌بندی
          </label>
          <CategoryPicker
            id="category"
            value={values.category}
            disabled={lockTerms}
            onChange={(slug) => setField("category", slug)}
            invalid={Boolean(fieldError("category"))}
          />
          {errorText("category")}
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
          {errorText("description")}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="startPrice" className="block text-sm font-medium">
              قیمت پایه (تومان)
            </label>
            <input
              id="startPrice"
              inputMode="numeric"
              disabled={lockTerms}
              value={showMoney(values.startPrice)}
              onChange={handleMoney("startPrice")}
              className={`${inputClass} ${border("startPrice")}`}
            />
            {errorText("startPrice")}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="bidStep" className="block text-sm font-medium">
              گام پیشنهاد (تومان)
            </label>
            <input
              id="bidStep"
              inputMode="numeric"
              disabled={lockTerms}
              value={showMoney(values.bidStep)}
              onChange={handleMoney("bidStep")}
              className={`${inputClass} ${border("bidStep")}`}
            />
            {errorText("bidStep")}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="duration" className="block text-sm font-medium">
            مدت مزایده
          </label>
          <select
            id="duration"
            value={values.duration}
            disabled={live}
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

        <ImageGalleryUpload
          id="images"
          images={images}
          onChange={setImages}
          allowCover={!images.some(isServerImage)}
          badges={badges}
        />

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
          aria-busy={submitting}
          className="w-full rounded-xl bg-btn py-3 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? "در حال ثبت..."
            : live
              ? "ذخیره‌ی تغییرات"
              : mode === "edit"
                ? "ذخیره و ارسال دوباره برای بررسی"
                : "ثبت مزایده"}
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
