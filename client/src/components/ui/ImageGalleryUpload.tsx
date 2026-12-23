import { useState } from "react";
import { ImagePlus, Star, X } from "lucide-react";
import Spinner from "./Spinner";
import { resizeImageFile } from "../../utils/image";

const ACCEPT = "image/jpeg,image/png,image/webp";

interface Props {
  id: string;
  images: string[];
  onChange: (images: string[]) => void;
  max?: number;
  label?: string;
  allowCover?: boolean;
  badges?: Record<string, string>;
}

export default function ImageGalleryUpload({
  id,
  images,
  onChange,
  max = 6,
  label = "تصاویر کالا",
  allowCover = true,
  badges,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  const addFiles = async (files: File[]) => {
    if (busy || files.length === 0) return;

    const room = Math.max(max - images.length, 0);
    const chosen = files.slice(0, room);
    const skipped = files.length - chosen.length;

    setError("");
    setBusy(true);

    const added: string[] = [];
    let failure = "";

    for (const file of chosen) {
      try {
        added.push(await resizeImageFile(file));
      } catch (e) {
        failure = e instanceof Error ? e.message : "تصویر قابل استفاده نیست.";
      }
    }

    if (added.length > 0) onChange([...images, ...added]);

    setError(
      failure ||
        (skipped > 0
          ? `حداکثر ${max.toLocaleString("fa-IR")} تصویر می‌توانید بارگذاری کنید.`
          : ""),
    );

    setBusy(false);
  };

  const makeCover = (index: number) =>
    onChange([images[index], ...images.filter((_, i) => i !== index)]);

  const remove = (index: number) =>
    onChange(images.filter((_, i) => i !== index));

  const full = images.length >= max;
  const number = (n: number) => n.toLocaleString("fa-IR");

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">
          {label} <span className="font-normal text-muted">(اختیاری)</span>
        </span>
        <span className="text-muted">
          {number(images.length)} از {number(max)}
        </span>
      </div>

      {images.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {images.map((src, index) => (
            <li key={`${index}-${src.length}`} className="relative">
              <img
                src={src}
                alt={`پیش‌نمایش تصویر ${number(index + 1)}`}
                className="aspect-square w-full rounded-xl border border-line object-cover"
              />

              {badges?.[src] && (
                <span className="absolute bottom-1 end-1 rounded-full border border-line bg-surface px-2 py-0.5 text-xs font-medium text-muted">
                  {badges[src]}
                </span>
              )}

              {index === 0 && (
                <span className="absolute start-1 top-1 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-white">
                  تصویر اصلی
                </span>
              )}

              <button
                type="button"
                onClick={() => remove(index)}
                aria-label={`حذف تصویر ${number(index + 1)}`}
                className="absolute -end-2 -top-2 flex size-7 items-center justify-center rounded-full border border-line bg-surface text-danger transition-colors hover:bg-hover"
              >
                <X size={14} />
              </button>

              {index > 0 && allowCover && (
                <button
                  type="button"
                  onClick={() => makeCover(index)}
                  aria-label={`انتخاب تصویر ${number(index + 1)} به‌عنوان تصویر اصلی`}
                  title="تصویر اصلی شود"
                  className="absolute bottom-1 start-1 flex size-7 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors hover:bg-hover"
                >
                  <Star size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <>
          <input
            id={id}
            type="file"
            accept={ACCEPT}
            multiple
            aria-label={label}
            disabled={busy}
            className="peer sr-only"
            onChange={(e) => {
              void addFiles(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />

          <label
            htmlFor={id}
            data-testid="dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void addFiles(Array.from(e.dataTransfer.files ?? []));
            }}
            className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors peer-focus-visible:border-primary ${
              dragging
                ? "border-primary bg-primary-soft"
                : "border-line bg-surface hover:bg-hover"
            } ${busy ? "pointer-events-none" : ""}`}
          >
            {busy ? (
              <>
                <Spinner size={28} className="text-primary" />
                <span role="status" className="text-sm font-medium">
                  در حال آماده‌سازی تصویر...
                </span>
              </>
            ) : (
              <>
                <ImagePlus size={32} className="text-primary" />
                <span className="font-medium">
                  برای انتخاب تصویر کلیک کنید یا آن را اینجا رها کنید
                </span>
                <span className="text-xs text-muted">
                  می‌توانید چند تصویر را یکجا انتخاب کنید؛ اولین تصویر، تصویر
                  اصلی است.
                </span>
              </>
            )}
          </label>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
