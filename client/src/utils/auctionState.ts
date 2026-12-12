import type { Auction } from "../types";

export type AuctionState = "running" | "ending-soon" | "ended";

export const ENDING_SOON_MS = 2 * 60 * 60 * 1000;

export const getAuctionState = (
  a: Pick<Auction, "endAt">,
  now: number = Date.now(),
): AuctionState => {
  if (a.endAt === null) return "running";
  const left = new Date(a.endAt).getTime() - now;
  if (left <= 0) return "ended";
  return left < ENDING_SOON_MS ? "ending-soon" : "running";
};
