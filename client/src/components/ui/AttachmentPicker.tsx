import { useState } from "react";
import type { ChangeEvent } from "react";
import { ImagePlus, X } from "lucide-react";
import Spinner from "./Spinner";
import { resizeImageFile } from "../../utils/image";

interface Props {
  images: string[];
  onChange: (images: string[]) => void;
  max?: number;
}

export default function AttachmentPicker({ images, onChange, max = 2 }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const add = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError("");
    setBusy(true);
    try {
      onChange([...images, await resizeImageFile(file)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تصویر قابل استفاده نیست.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3">
        {images.map((src, index) => (
          <div key={`${index}-${src.length}`} className="relative">
            <img
              src={src}
              alt={`پیوست ${(index + 1).toLocaleString("fa-IR")}`}
              className="h-20 w-20 rounded-xl object-cover"
            />
            <button
              type="button"
              onClick={() => onChange(images.filter((_, i) => i !== index))}
              aria-label={`حذف پیوست ${(index + 1).toLocaleString("fa-IR")}`}
              className="absolute -end-2 -top-2 flex size-6 items-center justify-center rounded-full border border-line bg-surface text-danger transition-colors hover:bg-hover"
            >
              <X size={14} />
            </button>
          </div>
        ))}

        {images.length < max && (
          <label className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-xs text-muted transition-colors focus-within:border-primary hover:bg-hover">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="افزودن تصویر"
              disabled={busy}
              onChange={(e) => void add(e)}
              className="sr-only"
            />
            {busy ? (
              <Spinner size={20} className="text-primary" />
            ) : (
              <ImagePlus size={22} />
            )}
            {busy ? "لطفاً صبر کنید" : "افزودن"}
          </label>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
