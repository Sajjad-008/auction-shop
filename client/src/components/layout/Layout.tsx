import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../sidebar/Sidebar";
import Navbar from "./Navbar";
import { CategoriesProvider } from "../../hooks/useCategories";
import { getBreadcrumb } from "../../utils/categoryTree";
import type { AppContext, Category } from "../../types";

interface Props extends AppContext {
  onLogout: () => void;
  dark: boolean;
  onToggleTheme: () => void;
  categories: Category[];
  reloadCategories: () => void;
}

export default function Layout({
  onLogout,
  dark,
  onToggleTheme,
  categories,
  reloadCategories,
  ...context
}: Props) {
  const { user, favorites, notifications } = context;
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const counts: Record<string, number> = {
    favorites: user ? favorites.length : 0,
    notifications: user ? notifications.unread : 0,
  };

  let title = "همه مزایده‌ها";

  if (pathname === "/seller") title = "داشبورد فروشنده";
  else if (pathname.startsWith("/seller/edit/")) title = "ویرایش مزایده";
  else if (pathname === "/seller/auctions") title = "مزایده‌های من";
  else if (pathname === "/seller/new") title = "ساخت مزایده‌ی جدید";
  else if (pathname === "/seller/orders") title = "سفارش‌ها";
  else if (pathname === "/me") title = "داشبورد من";
  else if (pathname === "/admin") title = "داشبورد مدیریت";
  else if (pathname === "/admin/review") title = "بررسی مزایده‌ها";
  else if (pathname === "/admin/roles") title = "نقش‌ها و دسترسی‌ها";
  else if (pathname === "/admin/orders") title = "همه‌ی سفارش‌ها";
  else if (pathname === "/admin/categories") title = "مدیریت دسته‌بندی‌ها";
  else if (pathname === "/admin/penalties") title = "جریمه‌ها و حساب‌ها";
  else if (pathname === "/admin/users") title = "مدیریت کاربران";
  else if (pathname === "/admin/audit") title = "گزارش ممیزی";
  else if (pathname === "/admin/images") title = "بررسی تصویرها";
  else if (pathname === "/admin/moderation") title = "عبارت‌های ممنوع";
  else if (pathname.startsWith("/admin")) title = "پنل مدیریت";
  else if (pathname === "/active") title = "مزایده‌های فعال";
  else if (pathname === "/my-bids") title = "پیشنهادهای من";
  else if (pathname === "/settlements") title = "خریدهای من";
  else if (pathname.startsWith("/settlements/")) title = "جزئیات خرید";
  else if (pathname.startsWith("/pay/")) title = "درگاه پرداخت";
  else if (pathname === "/penalties") title = "جریمه‌ها";
  else if (pathname === "/favorites") title = "علاقه‌مندی‌ها";
  else if (pathname === "/notifications") title = "اعلان‌ها";
  else if (pathname === "/search") title = "نتایج جستجو";
  else if (pathname === "/desk") title = "صندوق پشتیبانی";
  else if (pathname === "/support") title = "پشتیبانی";
  else if (pathname === "/support/new") title = "تیکت جدید";
  else if (pathname.startsWith("/support/")) title = "گفتگوی تیکت";
  else if (pathname.startsWith("/category/")) {
    const crumbs = getBreadcrumb(categories, pathname.split("/")[2] ?? "");
    title = crumbs[crumbs.length - 1]?.name ?? "دسته‌بندی";
  } else if (pathname.startsWith("/auction/")) {
    title = "جزئیات مزایده";
  }

  return (
    <CategoriesProvider value={{ categories, reload: reloadCategories }}>
      <div className="flex min-h-screen gap-4 p-4">
        <Sidebar
          counts={counts}
          user={user}
          onLogout={onLogout}
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <Navbar
            title={title}
            dark={dark}
            onToggleTheme={onToggleTheme}
            onOpenMenu={() => setMenuOpen(true)}
            user={user}
            notifications={notifications}
          />

          <main>
            <Outlet context={context satisfies AppContext} />
          </main>
        </div>
      </div>
    </CategoriesProvider>
  );
}
