import type { Category } from "../types";

export type TreeNode<T> = T & { children: TreeNode<T>[] };

interface Linked {
  slug: string;
  parentSlug: string | null;
}

export const buildTree = <T extends Linked>(list: T[]): TreeNode<T>[] => {
  const nodes = new Map<string, TreeNode<T>>(
    list.map((item) => [item.slug, { ...item, children: [] }]),
  );
  const roots: TreeNode<T>[] = [];
  for (const item of list) {
    const node = nodes.get(item.slug)!;
    const parent = item.parentSlug ? nodes.get(item.parentSlug) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
};

export const findCategory = <T extends Linked>(
  list: T[],
  slug: string,
): T | undefined => list.find((item) => item.slug === slug);

export const getBreadcrumb = <T extends Linked>(
  list: T[],
  slug: string,
): T[] => {
  const path: T[] = [];
  let current = findCategory(list, slug);
  while (current && path.length < 10) {
    path.unshift(current);
    current = current.parentSlug
      ? findCategory(list, current.parentSlug)
      : undefined;
  }
  return path;
};

export const getDescendantSlugs = <T extends Linked>(
  list: T[],
  slug: string,
): string[] => {
  if (!findCategory(list, slug)) return [];
  const found = [slug];
  for (let i = 0; i < found.length; i += 1) {
    for (const item of list) {
      if (item.parentSlug === found[i] && !found.includes(item.slug))
        found.push(item.slug);
    }
  }
  return found;
};

export const isLeaf = <T extends Linked>(list: T[], slug: string): boolean =>
  findCategory(list, slug) !== undefined &&
  !list.some((item) => item.parentSlug === slug);

export const leafOptions = (
  list: Category[],
): { slug: string; label: string }[] =>
  list
    .filter((item) => isLeaf(list, item.slug))
    .map((item) => ({
      slug: item.slug,
      label: getBreadcrumb(list, item.slug)
        .map((step) => step.name)
        .join(" › "),
    }));

export interface PositionChange {
  slug: string;
  position: number;
}

export const reorderSiblings = (
  list: { slug: string; parentSlug: string | null; position: number }[],
  slug: string,
  direction: "up" | "down",
): PositionChange[] => {
  const node = list.find((item) => item.slug === slug);
  if (!node) return [];

  const siblings = list
    .filter((item) => item.parentSlug === node.parentSlug)
    .sort((a, b) => a.position - b.position || a.slug.localeCompare(b.slug));
  const index = siblings.findIndex((item) => item.slug === slug);
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= siblings.length) return [];

  const ordered = [...siblings];
  [ordered[index], ordered[target]] = [ordered[target], ordered[index]];

  return ordered.flatMap((item, i) =>
    item.position === i + 1 ? [] : [{ slug: item.slug, position: i + 1 }],
  );
};
