export interface CategoryNodeRow {
  id: number;
  slug: string;
  parent_id: number | null;
  position: number;
  is_active: boolean;
  path: string;
  depth: number;
}

export const MAX_DEPTH = 4;

export const pathIds = (path: string): number[] =>
  path.split("/").filter(Boolean).map(Number);

export const visibleCategories = <T extends CategoryNodeRow>(
  rows: T[],
): T[] => {
  const inactive = new Set(
    rows.filter((row) => !row.is_active).map((row) => row.id),
  );
  return rows.filter(
    (row) => !pathIds(row.path).some((id) => inactive.has(id)),
  );
};

export type Selectability = "ok" | "unknown" | "not_leaf";

export const selectability = (
  rows: CategoryNodeRow[],
  slug: string,
): Selectability => {
  const visible = visibleCategories(rows);
  const node = visible.find((row) => row.slug === slug);
  if (!node) return "unknown";
  return visible.some((row) => row.parent_id === node.id) ? "not_leaf" : "ok";
};

export const aggregateCounts = (
  rows: CategoryNodeRow[],
  direct: Map<number, number>,
): Map<number, number> => {
  const totals = new Map<number, number>();
  for (const row of rows) {
    let total = 0;
    for (const other of rows) {
      if (other.path.startsWith(row.path)) total += direct.get(other.id) ?? 0;
    }
    totals.set(row.id, total);
  }
  return totals;
};

export const subtreeHeight = (
  rows: CategoryNodeRow[],
  node: CategoryNodeRow,
): number =>
  rows
    .filter((row) => row.path.startsWith(node.path))
    .reduce((max, row) => Math.max(max, row.depth - node.depth + 1), 1);

export const isInSubtree = (
  ancestor: CategoryNodeRow,
  node: CategoryNodeRow,
): boolean => node.path.startsWith(ancestor.path);
