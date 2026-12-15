import { useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import Spinner from "./Spinner";

const ACCEPT = "image/jpeg,image/png,image/webp";

interface Props {
  id: string;
  value: string | null;
  onFile: (file: File) => void;
  onRemove: () => void;
  busy?: boolean;
  error?: string;
  label?: string;
}

export default function ImageUpload({
  id,
  value,
  onFile,
  onRemove,
  busy = false,
  error,
  label = "تصویر کالا",
}: Props) {
  const [dragging, setDragging] = useState(false);

  const choose = (file: File | undefined) => {
    if (file && !busy) onFile(file);
  };

  return (
    <div className="space-y-2">
      <span className="block text-sm font-medium">
        {label} <span className="font-normal text-muted">(اختیاری)</span>
      </span>

      <input
        id={id}
        type="file"
        accept={ACCEPT}
        aria-label={label}
        disabled={busy}
        className="peer sr-only"
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {value && !busy ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3">
          <img
            src={value}
            alt="پیش‌نمایش تصویر انتخاب‌شده"
            className="h-24 w-24 rounded-xl object-cover"
          />
          <div className="flex flex-wrap gap-2">
            <label
              htmlFor={id}
              className="rounded-xl border border-line px-4 py-2 text-sm font-medium transition-colors hover:bg-hover active:bg-primary-soft"
            >
              تغییر تصویر
            </label>
            <button
              type="button"
              onClick={onRemove}
              className="flex items-center gap-1.5 rounded-xl border border-line px-4 py-2 text-sm font-medium text-danger transition-colors hover:bg-hover active:bg-danger-soft"
            >
              <Trash2 size={16} />
              حذف تصویر
            </button>
          </div>
        </div>
      ) : (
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
            choose(e.dataTransfer.files?.[0]);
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
                JPEG، PNG یا WebP؛ تصویر به‌صورت خودکار کوچک می‌شود
              </span>
            </>
          )}
        </label>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
