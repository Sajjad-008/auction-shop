import { Link, useNavigate, useMatch } from "react-router-dom";
import { Gavel, X, LogOut } from "lucide-react";

import CategoryTree from "./CategoryTree";
import NavMenu from "./NavMenu";
import { useCategories } from "../../hooks/useCategories";

import type { User } from "../../types";
import { can } from "../../utils/access";
import { roleLabel } from "../../utils/paths";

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

        <NavMenu user={user} counts={counts} onNavigate={onClose} />

        {(!user || can(user, "bids.place")) && (
          <>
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
                  {`حساب ${roleLabel(user.role)}`}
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
