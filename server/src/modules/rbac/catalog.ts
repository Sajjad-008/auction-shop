export type PermissionGroup =
  | "buyer"
  | "seller"
  | "support"
  | "moderation"
  | "admin";

export interface PermissionDef {
  key: string;
  group: PermissionGroup;
  description: string;
}

// فهرست مرجع مجوزها؛ هر مسیر محافظت‌شده‌ی API یکی از این کلیدها را می‌خواهد
export const PERMISSIONS: PermissionDef[] = [
  {
    key: "bids.place",
    group: "buyer",
    description: "ثبت پیشنهاد در مزایده‌ها",
  },
  {
    key: "bids.view_own",
    group: "buyer",
    description: "مشاهده‌ی پیشنهادهای خود",
  },
  {
    key: "favorites.manage",
    group: "buyer",
    description: "مدیریت علاقه‌مندی‌ها",
  },
  {
    key: "purchases.manage",
    group: "buyer",
    description: "مدیریت خریدها (نشانی، پرداخت، تأیید دریافت)",
  },
  {
    key: "penalties.view_own",
    group: "buyer",
    description: "مشاهده‌ی جریمه‌های خود",
  },
  {
    key: "penalties.pay_own",
    group: "buyer",
    description: "پرداخت جریمه‌های خود",
  },

  { key: "auctions.create", group: "seller", description: "ساخت مزایده" },
  {
    key: "auctions.view_own",
    group: "seller",
    description: "مشاهده‌ی مزایده‌های خود",
  },
  {
    key: "auctions.update_own",
    group: "seller",
    description: "ویرایش مزایده و تصویرهای خود",
  },
  {
    key: "auctions.delete_own",
    group: "seller",
    description: "حذف مزایده‌ی خود",
  },
  {
    key: "sales.manage",
    group: "seller",
    description: "مدیریت فروش‌ها و ثبت ارسال کالا",
  },

  { key: "tickets.create", group: "support", description: "ثبت تیکت پشتیبانی" },
  {
    key: "tickets.view_own",
    group: "support",
    description: "مشاهده‌ی تیکت‌های خود",
  },
  {
    key: "tickets.answer",
    group: "support",
    description: "پاسخ به تیکت‌ها و مشاهده‌ی همه‌ی تیکت‌ها",
  },

  {
    key: "auctions.review",
    group: "moderation",
    description: "بررسی و تأیید یا رد مزایده‌ها",
  },
  {
    key: "auctions.remove",
    group: "moderation",
    description: "برداشتن مزایده‌ی منتشرشده",
  },
  {
    key: "images.review",
    group: "moderation",
    description: "بررسی تصویرهای مزایده‌ها",
  },
  {
    key: "terms.manage",
    group: "moderation",
    description: "مدیریت عبارت‌های ممنوع",
  },

  {
    key: "dashboard.view",
    group: "admin",
    description: "مشاهده‌ی داشبورد مدیریتی",
  },
  { key: "users.view", group: "admin", description: "مشاهده‌ی کاربران" },
  { key: "users.suspend", group: "admin", description: "مسدود کردن کاربر" },
  {
    key: "users.activate",
    group: "admin",
    description: "فعال‌سازی کاربر مسدود",
  },
  {
    key: "roles.view",
    group: "admin",
    description: "مشاهده‌ی نقش‌ها و مجوزها",
  },
  { key: "roles.create", group: "admin", description: "ساخت نقش" },
  {
    key: "roles.update",
    group: "admin",
    description: "ویرایش نقش و مجوزهای آن",
  },
  { key: "roles.delete", group: "admin", description: "حذف نقش" },
  {
    key: "roles.assign",
    group: "admin",
    description: "اختصاص و لغو نقش کاربران",
  },
  {
    key: "penalties.view_all",
    group: "admin",
    description: "مشاهده‌ی همه‌ی جریمه‌ها",
  },
  { key: "penalties.waive", group: "admin", description: "بخشودن جریمه" },
  {
    key: "orders.view_all",
    group: "admin",
    description: "مشاهده‌ی همه‌ی سفارش‌ها",
  },
  {
    key: "categories.manage",
    group: "admin",
    description: "مدیریت دسته‌بندی‌ها",
  },
  { key: "audit.view", group: "admin", description: "مشاهده‌ی گزارش ممیزی" },
];

const keysOf = (...groups: PermissionGroup[]): string[] =>
  PERMISSIONS.filter((p) => groups.includes(p.group)).map((p) => p.key);

export interface RoleDefault {
  name: string;
  description: string;
  permissions: string[];
}

// نقش‌های سامانه و مجوزهای اولیه‌شان (همان داده‌ی مهاجرت ۱۵)
export const ROLE_DEFAULTS: Record<string, RoleDefault> = {
  buyer: {
    name: "خریدار",
    description: "در مزایده‌ها پیشنهاد می‌دهد و خریدهای خود را تکمیل می‌کند.",
    permissions: [
      "bids.place",
      "bids.view_own",
      "favorites.manage",
      "purchases.manage",
      "penalties.view_own",
      "penalties.pay_own",
      "tickets.create",
      "tickets.view_own",
    ],
  },
  seller: {
    name: "فروشنده",
    description:
      "مزایده می‌سازد، آن را مدیریت می‌کند و کالای فروخته‌شده را ارسال می‌کند.",
    permissions: [
      "auctions.create",
      "auctions.view_own",
      "auctions.update_own",
      "auctions.delete_own",
      "sales.manage",
      "favorites.manage",
      "tickets.create",
      "tickets.view_own",
    ],
  },
  support: {
    name: "پشتیبان",
    description: "به تیکت‌های پشتیبانی کاربران پاسخ می‌دهد.",
    permissions: ["tickets.answer"],
  },
  moderator: {
    name: "مدیر محتوا",
    description: "مزایده‌ها، تصویرها و عبارت‌های ممنوع را بررسی می‌کند.",
    permissions: [
      "auctions.review",
      "auctions.remove",
      "images.review",
      "terms.manage",
      "dashboard.view",
    ],
  },
  admin: {
    name: "مدیر سامانه",
    description:
      "کاربران، نقش‌ها، دسته‌بندی‌ها و جریمه‌ها را مدیریت می‌کند و بر کل سامانه نظارت دارد.",
    permissions: keysOf("moderation", "admin"),
  },
};
