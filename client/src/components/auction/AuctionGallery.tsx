import { useState } from "react";
import AuctionImage from "./AuctionImage";
import Lightbox from "./Lightbox";

interface Props {
  images: string[];
  title: string;
}

export default function AuctionGallery({ images, title }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const total = images.length;

  if (total === 0)
    return (
      <AuctionImage src={null} alt={title} className="h-56 w-full rounded-xl" />
    );

  const label = (index: number) =>
    `نمایش تصویر ${(index + 1).toLocaleString("fa-IR")} از ${total.toLocaleString("fa-IR")} در اندازه‌ی کامل`;

  return (
    <>
      <div className="flex gap-2">
        <button
          type="button"
          aria-label={label(0)}
          onClick={() => setOpen(0)}
          className="min-w-0 flex-1 overflow-hidden rounded-xl transition-opacity hover:opacity-90"
        >
          <AuctionImage src={images[0]} alt={title} className="h-56 w-full" />
        </button>

        {total > 1 && (
          <ul
            aria-label="تصاویر دیگر"
            className="flex max-h-56 w-16 shrink-0 flex-col gap-2 overflow-y-auto"
          >
            {images.slice(1).map((src, i) => (
              <li key={src}>
                <button
                  type="button"
                  aria-label={label(i + 1)}
                  onClick={() => setOpen(i + 1)}
                  className="block h-16 w-16 overflow-hidden rounded-lg border border-line transition-colors hover:border-primary"
                >
                  <img
                    src={src}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {open !== null && (
        <Lightbox
          images={images}
          index={open}
          title={title}
          onIndexChange={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
