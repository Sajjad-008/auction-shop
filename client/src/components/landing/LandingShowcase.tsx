import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import ShowcaseCard from "./ShowcaseCard";
import { auctionStateMeta } from "./auctionStateMeta";
import { getAuctionState } from "../../utils/auctionState";
import type { AuctionState } from "../../utils/auctionState";
import { pickShowcase } from "../../utils/showcase";
import type { Auction } from "../../types";

const legendOrder: AuctionState[] = ["running", "ending-soon", "ended"];
const COLUMNS = 3;
const SECONDS_PER_CARD = 5;

export default function LandingShowcase({ auctions }: { auctions: Auction[] }) {
  const now = Date.now();
  const picked = pickShowcase(auctions, now);

  if (picked.length === 0) return null;

  const slides = picked.length > COLUMNS;

  return (
    <section
      id="showcase"
      aria-labelledby="showcase-title"
      className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12"
    >
      <div className="mb-8 space-y-2 text-center">
        <h2 id="showcase-title" className="text-2xl font-bold sm:text-3xl">
          مزایده‌ها در یک نگاه
        </h2>
        <p className="mx-auto max-w-2xl text-muted">
          نمونه‌ای از مزایده‌ها در وضعیت‌های مختلف؛ با هر وضعیت آشنا شوید و
          مزایده‌ی مورد نظر خود را باز کنید.
        </p>
      </div>

      <ul
        aria-label="راهنمای وضعیت‌ها"
        className="mb-6 flex flex-wrap justify-center gap-3"
      >
        {legendOrder.map((state) => (
          <li
            key={state}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm"
          >
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${auctionStateMeta[state].chip}`}
            >
              {auctionStateMeta[state].label}
            </span>
            <span className="text-muted">{auctionStateMeta[state].hint}</span>
          </li>
        ))}
      </ul>

      <div className="showcase-viewport" dir="rtl">
        <ul
          className={slides ? "showcase-track" : "showcase-static"}
          style={
            slides
              ? { animationDuration: `${picked.length * SECONDS_PER_CARD}s` }
              : undefined
          }
        >
          {picked.map((a) => (
            <li key={a.id} className="showcase-item">
              <ShowcaseCard auction={a} state={getAuctionState(a, now)} />
            </li>
          ))}
          {slides &&
            picked.map((a) => (
              <li
                key={`clone-${a.id}`}
                className="showcase-item showcase-clone"
                aria-hidden="true"
              >
                <ShowcaseCard
                  decorative
                  auction={a}
                  state={getAuctionState(a, now)}
                />
              </li>
            ))}
        </ul>
      </div>

      <div className="mt-6 text-center">
        <Link
          to="/auctions"
          className="inline-flex items-center gap-2 font-bold text-primary hover:underline"
        >
          مشاهده‌ی همه‌ی مزایده‌ها
          <ArrowLeft size={18} />
        </Link>
      </div>
    </section>
  );
}
