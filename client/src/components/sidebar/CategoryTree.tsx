import { useEffect, useMemo, useState } from "react";
import type { KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { buildTree, getBreadcrumb } from "../../utils/categoryTree";
import type { TreeNode } from "../../utils/categoryTree";
import type { Category } from "../../types";

interface Props {
  categories: Category[];
  activeSlug?: string;
  onNavigate?: () => void;
}

type Node = TreeNode<Category>;

interface BranchProps {
  node: Node;
  open: Set<string>;
  toggle: (slug: string, next?: boolean) => void;
  activeSlug?: string;
  onNavigate?: () => void;
}

function Branch({ node, open, toggle, activeSlug, onNavigate }: BranchProps) {
  const hasChildren = node.children.length > 0;
  const expanded = open.has(node.slug);
  const isActive = activeSlug === node.slug;

  const onKeyDown = (e: KeyboardEvent<HTMLAnchorElement>) => {
    if (!hasChildren) return;

    if (e.key === "ArrowLeft" && !expanded) {
      toggle(node.slug, true);
    }

    if (e.key === "ArrowRight" && expanded) {
      toggle(node.slug, false);
    }
  };

  return (
    <li
      role="treeitem"
      aria-expanded={hasChildren ? expanded : undefined}
      aria-selected={isActive}
    >
      <div className="flex items-center gap-1">
        {hasChildren ? (
          <button
            type="button"
            onClick={() => toggle(node.slug)}
            aria-label={`${expanded ? "بستن" : "باز کردن"} ${node.name}`}
            className="rounded-lg p-1 text-muted transition-colors hover:bg-hover active:bg-primary-soft"
          >
            <ChevronDown
              size={16}
              className={`transition-transform ${expanded ? "" : "rotate-90"}`}
            />
          </button>
        ) : (
          <span className="w-6" aria-hidden="true" />
        )}

        <Link
          to={`/category/${node.slug}`}
          onClick={onNavigate}
          onKeyDown={onKeyDown}
          aria-current={isActive ? "page" : undefined}
          className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2 py-2 text-sm transition-colors hover:bg-hover active:bg-primary-soft ${
            isActive ? "bg-primary-soft font-bold text-primary" : ""
          }`}
        >
          <span className="truncate">{node.name}</span>

          <span className="rounded-full bg-hover px-2 text-xs text-muted">
            {node.count.toLocaleString("fa-IR")}
          </span>
        </Link>
      </div>

      {hasChildren && expanded && (
        <ul role="group" className="ms-4 space-y-1 border-s border-line ps-1">
          {node.children.map((child) => (
            <Branch
              key={child.slug}
              node={child}
              open={open}
              toggle={toggle}
              activeSlug={activeSlug}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function CategoryTree({
  categories,
  activeSlug,
  onNavigate,
}: Props) {
  const tree = useMemo(() => buildTree(categories), [categories]);

  const [open, setOpen] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!activeSlug) return;

    const ancestors = getBreadcrumb(categories, activeSlug)
      .slice(0, -1)
      .map((step) => step.slug);

    if (ancestors.length === 0) return;

    setOpen((current) => new Set([...current, ...ancestors]));
  }, [activeSlug, categories]);

  const toggle = (slug: string, next?: boolean) => {
    setOpen((current) => {
      const copy = new Set(current);
      const shouldOpen = next ?? !copy.has(slug);

      if (shouldOpen) {
        copy.add(slug);
      } else {
        copy.delete(slug);
      }

      return copy;
    });
  };

  if (tree.length === 0) return null;

  return (
    <ul role="tree" aria-label="دسته‌بندی‌ها" className="space-y-1">
      {tree.map((node) => (
        <Branch
          key={node.slug}
          node={node}
          open={open}
          toggle={toggle}
          activeSlug={activeSlug}
          onNavigate={onNavigate}
        />
      ))}
    </ul>
  );
}
