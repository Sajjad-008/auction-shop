import { getAuctionState } from "./auctionState";
import type { Auction } from "../types";

export const SHOWCASE_SIZE = 6;

const endTime = (a: Auction) =>
  a.endAt ? new Date(a.endAt).getTime() : Infinity;

export const pickShowcase = (
  auctions: Auction[],
  now: number = Date.now(),
  size: number = SHOWCASE_SIZE,
): Auction[] => {
  const running = auctions.filter((a) => getAuctionState(a, now) !== "ended");
  const ended = auctions.filter((a) => getAuctionState(a, now) === "ended");

  const endingSoonest = [...running].sort(
    (a, b) => endTime(a) - endTime(b) || a.id - b.id,
  );
  const mostBids = [...running].sort(
    (a, b) => b.bidCount - a.bidCount || a.id - b.id,
  );
  const newest = [...running].sort((a, b) => b.id - a.id);
  const recentlyEnded = [...ended].sort(
    (a, b) => endTime(b) - endTime(a) || a.id - b.id,
  );

  const chosen: Auction[] = [];
  const take = (list: Auction[], count: number) => {
    let left = count;
    for (const a of list) {
      if (left <= 0 || chosen.length >= size) return;
      if (chosen.some((c) => c.id === a.id)) continue;
      chosen.push(a);
      left -= 1;
    }
  };

  take(endingSoonest, 2);
  take(mostBids, 2);
  take(newest, 1);
  take(recentlyEnded, 1);
  take(endingSoonest, size);
  take(recentlyEnded, size);

  return chosen;
};
