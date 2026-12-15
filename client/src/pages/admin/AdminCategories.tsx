import { useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  FolderInput,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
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
import {
  buildTree,
  getBreadcrumb,
  getDescendantSlugs,
  reorderSiblings,
} from "../../utils/categoryTree";
import type { TreeNode } from "../../utils/categoryTree";
import type { AdminCategory } from "../../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";
const inputClass =
  "w-full rounded-xl border border-line bg-bg px-4 py-2.5 outline-none focus:border-primary";
const textBtn =
  "rounded-xl border border-line px-4 py-2 text-sm font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-50";

type Panel =
  | { kind: "add"; parent: string | null }
  | { kind: "rename"; slug: string }
  | { kind: "move"; slug: string };

function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`flex size-8 items-center justify-center rounded-lg border border-transparent transition-colors enabled:hover:border-line enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-40 ${
        danger ? "text-danger" : "text-muted"
      }`}
    >
      {children}
    </button>
  );
}

function Badge({
  children,
  tone = "plain",
}: {
  children: ReactNode;
  tone?: "plain" | "warn";
}) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
        tone === "warn" ? "bg-danger-soft text-danger" : "bg-hover text-muted"
      }`}
    >
      {children}
    </span>
  );
}

export default function AdminCategories() {
  const { reload: reloadPublic } = useCategories();
  const { data, error, loading, reload } = useApi(
    (signal) => adminListCategories(signal),
    [],
  );
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [parent, setParent] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const list = useMemo(() => data ?? [], [data]);
  const tree = useMemo(() => buildTree(list), [list]);
  const q = query.trim().toLowerCase();

  // هنگام جستجو، دسته‌های منطبق و همه‌ی والدهایشان نگه داشته می‌شوند
  const keep = useMemo(() => {
    if (!q) return null;
    const found = new Set<string>();
    for (const c of list) {
      if (c.name.toLowerCase().includes(q) || c.slug.includes(q)) {
        for (const step of getBreadcrumb(list, c.slug)) found.add(step.slug);
      }
    }
    return found;
  }, [list, q]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const toggle = (value: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });

  const openPanel = (next: Panel, initialName = "") => {
    setPanel(next);
    setName(initialName);
    setSlug("");
    setParent("");
    setMessage("");
    setConfirming(null);
  };

  const run = async (action: () => Promise<unknown>, parentToOpen?: string) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setPanel(null);
      setConfirming(null);
      if (parentToOpen)
        setExpanded((current) => new Set([...current, parentToOpen]));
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
    if (!panel) return;

    if (panel.kind === "move") {
      void run(
        () => moveCategory(panel.slug, parent === "" ? null : parent),
        parent || undefined,
      );
      return;
    }

    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setMessage("نام دسته‌بندی باید بین ۲ تا ۶۰ حرف باشد.");
      return;
    }

    if (panel.kind === "rename") {
      void run(() => updateCategory(panel.slug, { name: trimmed }));
      return;
    }

    const cleanSlug = slug.trim();
    void run(
      () =>
        createCategory({
          name: trimmed,
          ...(cleanSlug ? { slug: cleanSlug } : {}),
          parentSlug: panel.parent,
        }),
      panel.parent ?? undefined,
    );
  };

  const reorder = (target: string, direction: "up" | "down") =>
    void run(async () => {
      for (const change of reorderSiblings(list, target, direction)) {
        await updateCategory(change.slug, { position: change.position });
      }
    });

  const moveTargets = (current: string): AdminCategory[] => {
    const blocked = new Set(getDescendantSlugs(list, current));
    return list.filter((c) => !blocked.has(c.slug));
  };

  const form = (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-3 rounded-xl border border-line bg-bg p-4"
    >
      {panel?.kind === "move" ? (
        <div className="space-y-1.5">
          <label htmlFor="move-parent" className="block text-sm font-medium">
            دسته‌ی والد جدید
          </label>
          <select
            id="move-parent"
            value={parent}
            onChange={(e) => setParent(e.target.value)}
            className={inputClass}
          >
            <option value="">بدون والد (دسته‌ی اصلی)</option>
            {moveTargets(panel.slug).map((c) => (
              <option key={c.slug} value={c.slug}>
                {`${"— ".repeat(c.depth - 1)}${c.name}`}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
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
          {panel?.kind === "add" && (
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
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="rounded-xl bg-btn px-5 py-2 text-sm font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
        >
          ثبت
        </button>
        <button
          type="button"
          onClick={() => setPanel(null)}
          className={textBtn}
        >
          انصراف
        </button>
      </div>
    </form>
  );

  const renderNode = (node: TreeNode<AdminCategory>) => {
    if (keep && !keep.has(node.slug)) return null;
    const open = q ? true : expanded.has(node.slug);
    const hasChildren = node.children.length > 0;
    const locked = node.childCount > 0 || node.auctionCount > 0;
    const here = panel && "slug" in panel && panel.slug === node.slug;
    const addingHere = panel?.kind === "add" && panel.parent === node.slug;

    return (
      <li key={node.slug} className="space-y-2">
        <div
          className={`flex items-center gap-2 rounded-xl border border-line px-3 py-2 ${
            node.isActive ? "bg-surface" : "bg-surface opacity-70"
          }`}
          style={{ paddingInlineStart: `${0.5 + (node.depth - 1) * 1.5}rem` }}
        >
          {hasChildren ? (
            <button
              type="button"
              aria-label={`${open ? "بستن" : "باز کردن"} ${node.name}`}
              aria-expanded={open}
              onClick={() => toggle(node.slug)}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover active:bg-primary-soft"
            >
              <ChevronDown
                size={18}
                className={`transition-transform ${open ? "" : "rotate-90"}`}
              />
            </button>
          ) : (
            <span className="size-8 shrink-0" aria-hidden="true" />
          )}

          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-bold">
              <span className="truncate">{node.name}</span>
              {!node.isActive && <Badge tone="warn">غیرفعال</Badge>}
            </p>
            <p className="text-xs text-muted" dir="ltr">
              {node.slug}
            </p>
          </div>

          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <Badge>{node.childCount.toLocaleString("fa-IR")} زیرشاخه</Badge>
            <Badge>{node.auctionCount.toLocaleString("fa-IR")} مزایده</Badge>
          </div>

          {confirming === node.slug ? (
            <div className="flex shrink-0 items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => void run(() => deleteCategory(node.slug))}
                disabled={busy}
                aria-busy={busy}
                className="rounded-lg bg-danger-soft px-3 py-1.5 font-bold text-danger transition-colors enabled:hover:bg-hover disabled:opacity-60"
              >
                بله، حذف شود
              </button>
              <button
                type="button"
                onClick={() => setConfirming(null)}
                className={textBtn}
              >
                خیر
              </button>
            </div>
          ) : (
            <div className="flex shrink-0 items-center">
              <IconButton
                label={`بالاتر بردن ${node.name}`}
                onClick={() => reorder(node.slug, "up")}
                disabled={
                  busy || reorderSiblings(list, node.slug, "up").length === 0
                }
              >
                <ArrowUp size={16} />
              </IconButton>
              <IconButton
                label={`پایین‌تر بردن ${node.name}`}
                onClick={() => reorder(node.slug, "down")}
                disabled={
                  busy || reorderSiblings(list, node.slug, "down").length === 0
                }
              >
                <ArrowDown size={16} />
              </IconButton>
              {node.depth < 4 && (
                <IconButton
                  label={`افزودن زیرشاخه به ${node.name}`}
                  onClick={() => openPanel({ kind: "add", parent: node.slug })}
                >
                  <Plus size={16} />
                </IconButton>
              )}
              <IconButton
                label={`تغییر نام ${node.name}`}
                onClick={() =>
                  openPanel({ kind: "rename", slug: node.slug }, node.name)
                }
              >
                <Pencil size={16} />
              </IconButton>
              <IconButton
                label={`انتقال ${node.name}`}
                onClick={() => openPanel({ kind: "move", slug: node.slug })}
              >
                <FolderInput size={16} />
              </IconButton>
              <IconButton
                label={`${node.isActive ? "غیرفعال کردن" : "فعال کردن"} ${node.name}`}
                onClick={() =>
                  void run(() =>
                    updateCategory(node.slug, { isActive: !node.isActive }),
                  )
                }
                disabled={busy}
              >
                {node.isActive ? <EyeOff size={16} /> : <Eye size={16} />}
              </IconButton>
              <IconButton
                label={`حذف ${node.name}`}
                onClick={() => setConfirming(node.slug)}
                disabled={locked || busy}
                danger
              >
                <Trash2 size={16} />
              </IconButton>
            </div>
          )}
        </div>

        {(here || addingHere) && (
          <div style={{ marginInlineStart: `${0.5 + node.depth * 1.5}rem` }}>
            {form}
          </div>
        )}

        {hasChildren && open && (
          <ul className="space-y-2">{node.children.map(renderNode)}</ul>
        )}
      </li>
    );
  };

  const roots = list.filter((c) => c.parentSlug === null).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3">
        <button
          type="button"
          onClick={() => openPanel({ kind: "add", parent: null })}
          className="flex items-center gap-2 rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
        >
          <Plus size={18} />
          افزودن دسته‌ی اصلی
        </button>

        <div className="relative min-w-48 flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted"
          />
          <input
            aria-label="جستجوی دسته‌بندی"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی نام یا شناسه..."
            className="w-full rounded-xl border border-line bg-bg py-2 pe-3 ps-9 outline-none focus:border-primary"
          />
        </div>

        <button
          type="button"
          aria-label="باز کردن همه"
          title="باز کردن همه"
          onClick={() =>
            setExpanded(
              new Set(list.filter((c) => c.childCount > 0).map((c) => c.slug)),
            )
          }
          className="flex size-10 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:bg-hover active:bg-primary-soft"
        >
          <ChevronsUpDown size={18} />
        </button>
        <button
          type="button"
          aria-label="بستن همه"
          title="بستن همه"
          onClick={() => setExpanded(new Set())}
          className="flex size-10 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:bg-hover active:bg-primary-soft"
        >
          <ChevronsDownUp size={18} />
        </button>
      </div>

      <p className="text-sm text-muted">
        {list.length.toLocaleString("fa-IR")} دسته‌بندی (
        {roots.toLocaleString("fa-IR")} دسته‌ی اصلی). دسته‌ها تا ۴ سطح تودرتو
        هستند و فروشنده فقط دسته‌ی بدون زیرشاخه را انتخاب می‌کند.
      </p>

      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      {panel?.kind === "add" && panel.parent === null && form}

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
