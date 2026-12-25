import type { Role } from "../types";

export const panelPath = (role: Role): string => {
  if (role === "seller") return "/seller";
  if (role === "admin" || role === "moderator") return "/admin";
  if (role === "support") return "/desk";
  return "/auctions";
};

export const roleLabels: Record<string, string> = {
  buyer: "خریدار",
  seller: "فروشنده",
  admin: "مدیر سامانه",
  support: "پشتیبان",
  moderator: "مدیر محتوا",
};

export const roleLabel = (key: string): string => roleLabels[key] ?? key;
