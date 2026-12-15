import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

interface Props {
  images: string[];
  index: number;
  title: string;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

const roundBtn =
  "absolute flex size-11 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70 active:bg-black/80";

export default function Lightbox({
  images,
  index,
  title,
  onIndexChange,
  onClose,
}: Props) {
  const total = images.length;
  const box = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const next = () => onIndexChange((index + 1) % total);
  const previous = () => onIndexChange((index - 1 + total) % total);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft" && total > 1) {
        next();
      } else if (e.key === "ArrowRight" && total > 1) {
        previous();
      } else if (e.key === "Tab") {
        const buttons = Array.from(
          box.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
        );
        if (buttons.length === 0) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  const stop = (action: () => void) => (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    action();
  };

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label={`تصاویر ${title}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <button
        ref={closeButton}
        type="button"
        aria-label="بستن"
        onClick={stop(onClose)}
        className={`${roundBtn} left-4 top-4`}
      >
        <X size={22} />
      </button>

      {total > 1 && (
        <>
          <button
            type="button"
            aria-label="تصویر بعدی"
            onClick={stop(next)}
            className={`${roundBtn} left-4 top-1/2 -translate-y-1/2`}
          >
            <ChevronLeft size={26} />
          </button>
          <button
            type="button"
            aria-label="تصویر قبلی"
            onClick={stop(previous)}
            className={`${roundBtn} right-4 top-1/2 -translate-y-1/2`}
          >
            <ChevronRight size={26} />
          </button>
        </>
      )}

      <img
        src={images[index]}
        alt={`${title} — تصویر ${(index + 1).toLocaleString("fa-IR")} از ${total.toLocaleString("fa-IR")}`}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
      />

      {total > 1 && (
        <p className="absolute bottom-4 rounded-full bg-black/50 px-4 py-1 text-sm text-white">
          {(index + 1).toLocaleString("fa-IR")} از{" "}
          {total.toLocaleString("fa-IR")}
        </p>
      )}
    </div>,
    document.body,
  );
}
