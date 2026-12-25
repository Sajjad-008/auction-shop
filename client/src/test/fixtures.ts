import type { Auction, Bid, Role, User } from "../types";

export const NOW = new Date("2026-01-01T12:00:00.000Z");

export const minutesFromNow = (minutes: number): string =>
  new Date(NOW.getTime() + minutes * 60_000).toISOString();

export const makeUser = (role: Role): User => {
  const permissions: Record<string, string[]> = {
    buyer: [
      "bids.place",
      "favorites.manage",
      "tickets.create",
      "tickets.view_own",
      "penalties.view_own",
      "penalties.pay_own",
    ],
    seller: [
      "auctions.create",
      "auctions.view_own",
      "auctions.update_own",
      "auctions.delete_own",
      "favorites.manage",
      "tickets.create",
      "tickets.view_own",
    ],
    support: ["tickets.answer", "tickets.view_all"],
    admin: [
      "dashboard.view",
      "auctions.review",
      "auctions.remove",
      "bids.place",
      "purchases.manage",
      "sales.manage",
      "penalties.view_all",
      "penalties.waive",
      "tickets.answer",
      "tickets.view_all",
      "categories.manage",
      "terms.manage",
      "images.review",
      "audit.view",
    ],
  };

  return {
    name: "کاربر آزمایشی",
    email: `${role}@example.com`,
    role,
    roles: [role],
    permissions: permissions[role] ?? [],
  };
};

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
