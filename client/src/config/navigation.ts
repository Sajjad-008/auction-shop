import {
  Bell,
  CircleDollarSign,
  FolderTree,
  Heart,
  House,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  List,
  Package,
  ReceiptText,
  Scale,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { canAny } from "../utils/access";
import type { User } from "../types";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  permission?: string[];
  auth?: boolean;
  end?: boolean;
  countKey?: "favorites" | "notifications";
}

export interface NavSection {
  key: string;
  title: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    key: "browse",
    title: "مزایده‌ها",
    items: [
      { to: "/auctions", label: "همه مزایده‌ها", icon: House, end: true },
      { to: "/active", label: "مزایده‌های فعال", icon: List },
    ],
  },
  {
    key: "buyer",
    title: "خرید",
    items: [
      {
        to: "/me",
        label: "داشبورد من",
        icon: LayoutDashboard,
        permission: ["bids.view_own"],
        end: true,
      },
      {
        to: "/my-bids",
        label: "پیشنهادهای من",
        icon: CircleDollarSign,
        permission: ["bids.view_own"],
      },
      {
        to: "/settlements",
        label: "خریدهای من",
        icon: Package,
        permission: ["purchases.manage"],
      },
      {
        to: "/favorites",
        label: "علاقه‌مندی‌ها",
        icon: Heart,
        permission: ["favorites.manage"],
        countKey: "favorites",
      },
      {
        to: "/penalties",
        label: "جریمه‌ها",
        icon: Scale,
        permission: ["penalties.view_own"],
      },
    ],
  },
  {
    key: "seller",
    title: "فروش",
    items: [
      {
        to: "/seller",
        label: "داشبورد فروشنده",
        icon: LayoutDashboard,
        permission: ["auctions.view_own"],
        end: true,
      },
      {
        to: "/seller/auctions",
        label: "مزایده‌های من",
        icon: List,
        permission: ["auctions.view_own"],
      },
      {
        to: "/seller/new",
        label: "ساخت مزایده",
        icon: Package,
        permission: ["auctions.create"],
      },
      {
        to: "/seller/orders",
        label: "سفارش‌ها",
        icon: Truck,
        permission: ["sales.manage"],
      },
    ],
  },
  {
    key: "support",
    title: "پشتیبانی",
    items: [
      {
        to: "/support",
        label: "تیکت‌های من",
        icon: LifeBuoy,
        permission: ["tickets.view_own"],
      },
      {
        to: "/desk",
        label: "صندوق پشتیبانی",
        icon: Inbox,
        permission: ["tickets.answer"],
      },
    ],
  },
  {
    key: "content",
    title: "مدیریت محتوا",
    items: [
      {
        to: "/admin/review",
        label: "بررسی مزایده‌ها",
        icon: ShieldCheck,
        permission: ["auctions.review"],
      },
      {
        to: "/admin/images",
        label: "بررسی تصویرها",
        icon: ImageIcon,
        permission: ["images.review"],
      },
      {
        to: "/admin/moderation",
        label: "عبارت‌های ممنوع",
        icon: ShieldAlert,
        permission: ["terms.manage"],
      },
    ],
  },
  {
    key: "system",
    title: "مدیریت سامانه",
    items: [
      {
        to: "/admin",
        label: "داشبورد مدیریت",
        icon: LayoutDashboard,
        permission: ["dashboard.view"],
        end: true,
      },
      {
        to: "/admin/users",
        label: "کاربران",
        icon: Users,
        permission: ["users.view"],
      },
      {
        to: "/admin/roles",
        label: "نقش‌ها و دسترسی‌ها",
        icon: KeyRound,
        permission: ["roles.view"],
      },
      {
        to: "/admin/categories",
        label: "دسته‌بندی‌ها",
        icon: FolderTree,
        permission: ["categories.manage"],
      },
      {
        to: "/admin/orders",
        label: "همه‌ی سفارش‌ها",
        icon: ReceiptText,
        permission: ["orders.view_all"],
      },
      {
        to: "/admin/penalties",
        label: "جریمه‌ها و حساب‌ها",
        icon: Scale,
        permission: ["penalties.view_all"],
      },
      {
        to: "/admin/audit",
        label: "گزارش ممیزی",
        icon: ScrollText,
        permission: ["audit.view"],
      },
    ],
  },
  {
    key: "account",
    title: "حساب",
    items: [
      {
        to: "/notifications",
        label: "اعلان‌ها",
        icon: Bell,
        auth: true,
        countKey: "notifications",
      },
    ],
  },
];

const visible = (item: NavItem, user: User | null): boolean => {
  if (item.permission) return canAny(user, item.permission);
  if (item.auth) return user !== null;
  return true;
};

export const visibleSections = (user: User | null): NavSection[] =>
  NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => visible(item, user)),
  })).filter((section) => section.items.length > 0);
