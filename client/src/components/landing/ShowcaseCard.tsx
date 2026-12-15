import { Link } from "react-router-dom";
import AuctionImage from "../auction/AuctionImage";
import CountdownTimer from "../auction/CountdownTimer";
import { auctionStateMeta } from "./auctionStateMeta";
import { formatToman, getCurrentPrice } from "../../utils/auction";
import type { AuctionState } from "../../utils/auctionState";
import type { Auction } from "../../types";

interface Props {
  auction: Auction;
  state: AuctionState;
  decorative?: boolean;
}

export default function ShowcaseCard({ auction, state, decorative }: Props) {
  const meta = auctionStateMeta[state];
  const ended = state === "ended";

  return (
    <Link
      to={`/auction/${auction.id}`}
      tabIndex={decorative ? -1 : undefined}
      className={`flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:bg-hover ${
        ended ? "opacity-80" : ""
      }`}
    >
      <div className="relative">
        <AuctionImage
          src={auction.image}
          alt={auction.title}
          className="h-36 w-full"
        />

        <span
          className={`absolute start-3 top-3 rounded-full px-3 py-1 text-xs font-bold ${meta.chip}`}
        >
          {meta.label}
        </span>
      </div>

      <div className="space-y-2 p-4">
        <h3 className="truncate font-bold">{auction.title}</h3>

        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-muted">
              {ended ? "قیمت نهایی" : "قیمت فعلی"}
            </p>

            <p className="font-bold text-primary">
              {formatToman(getCurrentPrice(auction))}
            </p>
          </div>

          {!ended && auction.endAt && <CountdownTimer endAt={auction.endAt} />}
        </div>

        <p className="text-xs text-muted">
          {auction.bidCount.toLocaleString("fa-IR")} پیشنهاد ثبت شده
        </p>
      </div>
    </Link>
  );
}
