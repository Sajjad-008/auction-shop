import { Link, NavLink, useNavigate, useMatch } from "react-router-dom";
import {
  Bell,
  CircleDollarSign,
  CirclePlus,
  FolderTree,
  Gavel,
  Heart,
  House,
  LayoutDashboard,
  LifeBuoy,
  List,
  LogOut,
  Package,
  Truck,
  ShieldCheck,
  X,
  Scale,
  Users,
  ScrollText,
  Image as ImageIcon,
  ShieldAlert,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import CategoryTree from "./CategoryTree";
import { useCategories } from "../../hooks/useCategories";

import type { User } from "../../types";
import { roleLabels } from "../../utils/paths";

interface ItemProps {
  to: string;
  end?: boolean;
  icon: LucideIcon;
  label: string;
  count?: number;
  onClick: () => void;
}

function Item({ to, end, icon: Icon, label, count, onClick }: ItemProps) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors active:bg-primary-soft ${
          isActive
            ? "bg-primary-soft font-bold text-primary"
            : "text-fg hover:bg-hover"
        }`
      }
    >
      <Icon size={20} />

      <span className="flex-1 text-right">{label}</span>

      {count !== undefined && (
        <span className="rounded-full bg-bg px-2 text-xs text-muted">
          {count.toLocaleString("fa-IR")}
        </span>
      )}
    </NavLink>
  );
}

interface Props {
  counts: Record<string, number>;
  user: User | null;
  onLogout: () => void;
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({
  counts,
  user,
  onLogout,
  open,
  onClose,
}: Props) {
  const isSupport = user?.role === "support";
  const isSeller = user?.role === "seller";
  const isAdmin = user?.role === "admin";

  const navigate = useNavigate();

  // دریافت دسته‌بندی‌ها از API
  const { categories } = useCategories();

  // تشخیص دسته‌بندی فعال از مسیر فعلی
  const activeSlug = useMatch("/category/:slug")?.params.slug;

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed bottom-3 right-3 top-3 z-40 flex w-72 flex-col gap-1 overflow-y-auto rounded-2xl border border-line bg-surface p-4 transition-transform lg:sticky lg:bottom-auto lg:right-auto lg:top-4 lg:z-auto lg:h-[calc(100vh-2rem)] lg:shrink-0 lg:translate-x-0 ${
          open ? "translate-x-0" : "translate-x-[110%]"
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <Link
            to="/"
            onClick={onClose}
            className="flex items-center gap-2 text-xl font-bold text-primary"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-btn text-white">
              <Gavel size={20} />
            </span>
            اوج‌بها
          </Link>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-hover active:bg-primary-soft lg:hidden"
            aria-label="بستن منو"
          >
            <X size={22} />
          </button>
        </div>

        {isSupport ? (
          <>
            <p className="px-3 pt-2 text-xs font-bold text-muted">پشتیبانی</p>

            <Item
              to="/desk"
              end
              icon={LifeBuoy}
              label="صندوق پشتیبانی"
              onClick={onClose}
            />

            <p className="px-3 pt-4 text-xs font-bold text-muted">عمومی</p>

            <Item
              to="/auctions"
              icon={House}
              label="مشاهده‌ی سایت"
              onClick={onClose}
            />
          </>
        ) : isAdmin ? (
          <>
            <p className="px-3 pt-2 text-xs font-bold text-muted">پنل مدیریت</p>

            <Item
              to="/admin"
              end
              icon={ShieldCheck}
              label="بررسی مزایده‌ها"
              onClick={onClose}
            />

            <Item
              to="/admin/images"
              icon={ImageIcon}
              label="بررسی تصویرها"
              onClick={onClose}
            />

            <Item
              to="/admin/moderation"
              icon={ShieldAlert}
              label="عبارت‌های ممنوع"
              onClick={onClose}
            />

            <Item
              to="/admin/penalties"
              icon={Scale}
              label="جریمه‌ها و حساب‌ها"
              onClick={onClose}
            />

            <Item
              to="/admin/categories"
              icon={FolderTree}
              label="دسته‌بندی‌ها"
              onClick={onClose}
            />

            <Item
              to="/admin/users"
              icon={Users}
              label="کاربران"
              onClick={onClose}
            />

            <Item
              to="/admin/audit"
              icon={ScrollText}
              label="گزارش ممیزی"
              onClick={onClose}
            />

            <p className="px-3 pt-4 text-xs font-bold text-muted">عمومی</p>

            <Item
              to="/auctions"
              icon={House}
              label="مشاهده‌ی سایت"
              onClick={onClose}
            />

            <Item
              to="/notifications"
              icon={Bell}
              label="اعلان‌ها"
              count={counts.notifications}
              onClick={onClose}
            />
          </>
        ) : isSeller ? (
          <>
            <p className="px-3 pt-2 text-xs font-bold text-muted">
              پنل فروشنده
            </p>

            <Item
              to="/seller"
              end
              icon={LayoutDashboard}
              label="داشبورد"
              onClick={onClose}
            />

            <Item
              to="/seller/auctions"
              icon={Package}
              label="مزایده‌های من"
              count={counts.sellerAuctions}
              onClick={onClose}
            />

            <Item
              to="/seller/orders"
              icon={Truck}
              label="سفارش‌ها"
              onClick={onClose}
            />

            <Item
              to="/seller/new"
              icon={CirclePlus}
              label="ساخت مزایده"
              onClick={onClose}
            />

            <p className="px-3 pt-4 text-xs font-bold text-muted">عمومی</p>

            <Item
              to="/auctions"
              icon={House}
              label="مشاهده‌ی سایت"
              onClick={onClose}
            />

            <Item
              to="/notifications"
              icon={Bell}
              label="اعلان‌ها"
              count={counts.notifications}
              onClick={onClose}
            />

            <Item
              to="/support"
              icon={LifeBuoy}
              label="پشتیبانی"
              onClick={onClose}
            />
          </>
        ) : (
          <>
            <p className="px-3 pt-2 text-xs font-bold text-muted">منو</p>

            <Item
              to="/auctions"
              icon={House}
              label="همه مزایده‌ها"
              onClick={onClose}
            />

            <Item
              to="/active"
              icon={List}
              label="مزایده‌های فعال"
              count={counts.active}
              onClick={onClose}
            />

            <Item
              to="/my-bids"
              icon={CircleDollarSign}
              label="پیشنهادهای من"
              count={counts.myBids}
              onClick={onClose}
            />

            <Item
              to="/settlements"
              icon={Package}
              label="خریدهای من"
              onClick={onClose}
            />

            <Item
              to="/penalties"
              icon={Scale}
              label="جریمه‌ها"
              onClick={onClose}
            />

            <Item
              to="/favorites"
              icon={Heart}
              label="علاقه‌مندی‌ها"
              count={counts.favorites}
              onClick={onClose}
            />

            <Item
              to="/notifications"
              icon={Bell}
              label="اعلان‌ها"
              count={counts.notifications}
              onClick={onClose}
            />

            <Item
              to="/support"
              icon={LifeBuoy}
              label="پشتیبانی"
              onClick={onClose}
            />

            <p className="px-3 pt-4 text-xs font-bold text-muted">
              دسته‌بندی‌ها
            </p>

            <CategoryTree
              categories={categories}
              activeSlug={activeSlug}
              onNavigate={onClose}
            />
          </>
        )}

        <div className="mt-auto pt-4">
          {user ? (
            <div className="flex items-center gap-3 rounded-xl bg-bg p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary">
                {user.name.charAt(0)}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{user.name}</p>

                <p className="text-xs font-medium text-primary">
                  {`حساب ${roleLabels[user.role]}`}
                </p>
              </div>

              <button
                onClick={() => {
                  onLogout();
                  onClose();
                  navigate("/");
                }}
                aria-label="خروج"
                className="rounded-lg p-1.5 text-danger transition-colors hover:bg-hover active:bg-danger-soft"
              >
                <LogOut size={18} />
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <Link
                to="/login"
                onClick={onClose}
                className="block rounded-xl bg-btn py-2.5 text-center text-sm font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
              >
                ورود
              </Link>

              <Link
                to="/signup"
                onClick={onClose}
                className="block rounded-xl border border-line py-2.5 text-center text-sm font-medium transition-colors hover:bg-hover active:bg-primary-soft"
              >
                ثبت‌نام
              </Link>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
