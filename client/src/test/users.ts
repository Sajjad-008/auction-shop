import type { Role, User } from "../types";

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  buyer: [
    "bids.place",
    "bids.view_own",
    "favorites.manage",
    "purchases.manage",
    "penalties.view_own",
    "penalties.pay_own",
    "tickets.create",
    "tickets.view_own",
  ],
  seller: [
    "auctions.create",
    "auctions.view_own",
    "auctions.update_own",
    "auctions.delete_own",
    "sales.manage",
    "favorites.manage",
    "tickets.create",
    "tickets.view_own",
  ],
  support: ["tickets.answer"],
  moderator: [
    "auctions.review",
    "auctions.remove",
    "images.review",
    "terms.manage",
    "dashboard.view",
  ],
  admin: [
    "auctions.review",
    "auctions.remove",
    "images.review",
    "terms.manage",
    "dashboard.view",
    "users.view",
    "users.suspend",
    "users.activate",
    "roles.view",
    "roles.create",
    "roles.update",
    "roles.delete",
    "roles.assign",
    "penalties.view_all",
    "penalties.waive",
    "orders.view_all",
    "categories.manage",
    "audit.view",
  ],
};

export const makeUser = (
  role: Role = "buyer",
  overrides: Partial<User> = {},
): User => ({
  name: "کاربر نمونه",
  email: `${role}@example.com`,
  role,
  roles: [role],
  permissions: ROLE_PERMISSIONS[role] ?? [],
  ...overrides,
});
