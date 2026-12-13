import type { Auction, Bid } from "../types";

export const NOW = new Date("2026-01-01T12:00:00.000Z");

export const minutesFromNow = (minutes: number): string =>
  new Date(NOW.getTime() + minutes * 60_000).toISOString();

export const makeBid = (
  user: string,
  amount: number,
  minutesAgo = 1,
  mine = false,
): Bid => ({
  user,
  amount,
  at: minutesFromNow(-minutesAgo),
  mine,
});

export const makeAuction = (overrides: Partial<Auction> = {}): Auction => ({
  id: 1,
  title: "ساعت مچی کلاسیک",
  category: "electronics",
  categoryName: "الکترونیک",
  image: null,
  startPrice: 1_000_000,
  bidStep: 100_000,
  currentPrice: 1_000_000,
  bidCount: 0,
  endAt: minutesFromNow(60),
  status: "running",
  createdAt: minutesFromNow(-60),
  round: 1,
  archived: false,
  ...overrides,
});
