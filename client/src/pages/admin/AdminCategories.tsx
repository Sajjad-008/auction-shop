import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  adminListCategories,
  createCategory,
  deleteCategory,
  moveCategory,
  updateCategory,
} from "../../api/categories";
import { ApiError } from "../../api/client";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import { useCategories } from "../../hooks/useCategories";
import { buildTree, getDescendantSlugs } from "../../utils/categoryTree";
import type { TreeNode } from "../../utils/categoryTree";
import type { AdminCategory } from "../../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";
const inputClass =
  "w-full rounded-xl border border-line bg-bg px-4 py-2.5 outline-none focus:border-primary";
const smallBtn =
  "rounded-lg border border-line px-3 py-1.5 text-sm transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-50";

type Mode =
  | { kind: "add"; parent: string | null }
  | { kind: "rename"; slug: string }
  | { kind: "move"; slug: string };

export default function AdminCategories() {
  const { reload: reloadPublic } = useCategories();
  const { data, error, loading, reload } = useApi(
    (signal) => adminListCategories(signal),
    [],
  );
  const [mode, setMode] = useState<Mode | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [parent, setParent] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const list = useMemo(() => data ?? [], [data]);
  const tree = useMemo(() => buildTree(list), [list]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const open = (next: Mode, initialName = "") => {
    setMode(next);
    setName(initialName);
    setSlug("");
    setParent("");
    setMessage("");
    setConfirming(null);
  };

  const close = () => {
    setMode(null);
    setMessage("");
  };

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setMode(null);
      setConfirming(null);
      reload();
      reloadPublic();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!mode) return;

    if (mode.kind === "move") {
      void run(() => moveCategory(mode.slug, parent === "" ? null : parent));
      return;
    }

    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setMessage("نام دسته‌بندی باید بین ۲ تا ۶۰ حرف باشد.");
      return;
    }

    if (mode.kind === "rename") {
      void run(() => updateCategory(mode.slug, { name: trimmed }));
      return;
    }

    const cleanSlug = slug.trim();
    void run(() =>
      createCategory({
        name: trimmed,
        ...(cleanSlug ? { slug: cleanSlug } : {}),
        parentSlug: mode.parent,
      }),
    );
  };

  const moveTargets = (current: string): AdminCategory[] => {
    const blocked = new Set(getDescendantSlugs(list, current));
    return list.filter((c) => !blocked.has(c.slug));
  };

  const renderNode = (node: TreeNode<AdminCategory>) => (
    <li key={node.slug}>
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3"
        style={{ marginInlineStart: `${(node.depth - 1) * 1.5}rem` }}
      >
        <div className="min-w-0">
          <p className="font-bold">
            {node.name}
            {!node.isActive && (
              <span className="ms-2 text-xs font-medium text-muted">
                غیرفعال
              </span>
            )}
          </p>
          <p className="text-xs text-muted">
            <span dir="ltr">{node.slug}</span> •{" "}
            {node.childCount.toLocaleString("fa-IR")} زیرشاخه •{" "}
            {node.auctionCount.toLocaleString("fa-IR")} مزایده
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {node.depth < 4 && (
            <button
              className={smallBtn}
              aria-label={`افزودن زیرشاخه به ${node.name}`}
              onClick={() => open({ kind: "add", parent: node.slug })}
            >
              زیرشاخه
            </button>
          )}
          <button
            className={smallBtn}
            aria-label={`تغییر نام ${node.name}`}
            onClick={() => open({ kind: "rename", slug: node.slug }, node.name)}
          >
            تغییر نام
          </button>
          <button
            className={smallBtn}
            aria-label={`انتقال ${node.name}`}
            onClick={() => open({ kind: "move", slug: node.slug })}
          >
            انتقال
          </button>
          <button
            className={smallBtn}
            aria-label={`${node.isActive ? "غیرفعال کردن" : "فعال کردن"} ${node.name}`}
            onClick={() =>
              void run(() =>
                updateCategory(node.slug, { isActive: !node.isActive }),
              )
            }
            disabled={busy}
          >
            {node.isActive ? "غیرفعال" : "فعال"}
          </button>

          {confirming === node.slug ? (
            <>
              <button
                className={`${smallBtn} text-danger`}
                onClick={() => void run(() => deleteCategory(node.slug))}
                disabled={busy}
              >
                بله، حذف شود
              </button>
              <button className={smallBtn} onClick={() => setConfirming(null)}>
                خیر
              </button>
            </>
          ) : (
            <button
              className={`${smallBtn} text-danger`}
              aria-label={`حذف ${node.name}`}
              disabled={node.childCount > 0 || node.auctionCount > 0}
              title={
                node.childCount > 0 || node.auctionCount > 0
                  ? "دسته‌ی دارای زیرشاخه یا مزایده حذف نمی‌شود"
                  : undefined
              }
              onClick={() => setConfirming(node.slug)}
            >
              حذف
            </button>
          )}
        </div>
      </div>

      {node.children.length > 0 && (
        <ul className="mt-2 space-y-2">{node.children.map(renderNode)}</ul>
      )}
    </li>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">
          دسته‌ها تا ۴ سطح تودرتو هستند. فروشنده فقط دسته‌ی بدون زیرشاخه را
          انتخاب می‌کند.
        </p>
        <button
          onClick={() => open({ kind: "add", parent: null })}
          className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
        >
          افزودن دسته‌ی اصلی
        </button>
      </div>

      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      {mode && (
        <form
          onSubmit={submit}
          noValidate
          className="space-y-3 rounded-2xl border border-line bg-surface p-4"
        >
          {mode.kind === "move" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="move-parent"
                className="block text-sm font-medium"
              >
                دسته‌ی والد جدید
              </label>
              <select
                id="move-parent"
                value={parent}
                onChange={(e) => setParent(e.target.value)}
                className={inputClass}
              >
                <option value="">بدون والد (دسته‌ی اصلی)</option>
                {moveTargets(mode.slug).map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {`${"— ".repeat(c.depth - 1)}${c.name}`}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="category-name"
                  className="block text-sm font-medium"
                >
                  نام دسته
                </label>
                <input
                  id="category-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </div>
              {mode.kind === "add" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="category-slug"
                    className="block text-sm font-medium"
                  >
                    شناسه (اختیاری، انگلیسی)
                  </label>
                  <input
                    id="category-slug"
                    dir="ltr"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className={inputClass}
                  />
                </div>
              )}
            </>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
            >
              ثبت
            </button>
            <button type="button" onClick={close} className={smallBtn}>
              انصراف
            </button>
          </div>
        </form>
      )}

      {tree.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface py-12 text-center text-muted">
          هنوز دسته‌بندی‌ای ساخته نشده است.
        </p>
      ) : (
        <ul className="space-y-2">{tree.map(renderNode)}</ul>
      )}
    </div>
  );
}
