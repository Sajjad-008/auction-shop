import { describe, expect, it } from "vitest";
import {
  aggregateCounts,
  isInSubtree,
  pathIds,
  selectability,
  subtreeHeight,
  visibleCategories,
} from "./tree.js";
import type { CategoryNodeRow } from "./tree.js";

const row = (
  id: number,
  slug: string,
  parentId: number | null,
  path: string,
  depth: number,
  isActive = true,
): CategoryNodeRow => ({
  id,
  slug,
  parent_id: parentId,
  position: id,
  is_active: isActive,
  path,
  depth,
});

const rows = [
  row(1, "root-a", null, "/1/", 1),
  row(2, "child-a1", 1, "/1/2/", 2),
  row(3, "leaf-a1x", 2, "/1/2/3/", 3),
  row(4, "leaf-a2", 1, "/1/4/", 2),
  row(5, "root-b", null, "/5/", 1),
  row(6, "leaf-b1", 5, "/5/6/", 2),
];

describe("pathIds", () => {
  it("reads the ids from a materialized path", () => {
    expect(pathIds("/1/2/3/")).toEqual([1, 2, 3]);
    expect(pathIds("/5/")).toEqual([5]);
  });
});

describe("visibleCategories", () => {
  it("keeps everything when all are active", () => {
    expect(visibleCategories(rows)).toHaveLength(6);
  });

  it("hides an inactive category together with its whole subtree", () => {
    const changed = rows.map((r) =>
      r.id === 2 ? { ...r, is_active: false } : r,
    );
    expect(visibleCategories(changed).map((r) => r.slug)).toEqual([
      "root-a",
      "leaf-a2",
      "root-b",
      "leaf-b1",
    ]);
  });
});

describe("selectability", () => {
  it("accepts a leaf", () => {
    expect(selectability(rows, "leaf-a1x")).toBe("ok");
    expect(selectability(rows, "leaf-b1")).toBe("ok");
  });

  it("rejects a category that has children", () => {
    expect(selectability(rows, "root-a")).toBe("not_leaf");
    expect(selectability(rows, "child-a1")).toBe("not_leaf");
  });

  it("treats unknown, inactive and orphaned categories as unknown", () => {
    expect(selectability(rows, "missing")).toBe("unknown");
    const inactive = rows.map((r) =>
      r.id === 6 ? { ...r, is_active: false } : r,
    );
    expect(selectability(inactive, "leaf-b1")).toBe("unknown");
    const parentInactive = rows.map((r) =>
      r.id === 5 ? { ...r, is_active: false } : r,
    );
    expect(selectability(parentInactive, "leaf-b1")).toBe("unknown");
  });

  it("makes a parent a leaf again when all its children are inactive", () => {
    const changed = rows.map((r) =>
      r.parent_id === 5 ? { ...r, is_active: false } : r,
    );
    expect(selectability(changed, "root-b")).toBe("ok");
  });
});

describe("aggregateCounts", () => {
  it("adds the counts of all descendants to each category", () => {
    const direct = new Map([
      [3, 2],
      [4, 1],
      [6, 5],
    ]);
    const totals = aggregateCounts(rows, direct);
    expect(totals.get(3)).toBe(2);
    expect(totals.get(2)).toBe(2);
    expect(totals.get(1)).toBe(3);
    expect(totals.get(5)).toBe(5);
  });

  it("counts auctions placed directly on a parent as well", () => {
    const totals = aggregateCounts(
      rows,
      new Map([
        [1, 4],
        [3, 1],
      ]),
    );
    expect(totals.get(1)).toBe(5);
    expect(totals.get(2)).toBe(1);
  });

  it("does not mix up ids that share a prefix", () => {
    const similar = [
      row(1, "a", null, "/1/", 1),
      row(12, "b", null, "/12/", 1),
    ];
    const totals = aggregateCounts(similar, new Map([[12, 7]]));
    expect(totals.get(1)).toBe(0);
    expect(totals.get(12)).toBe(7);
  });
});

describe("subtreeHeight and isInSubtree", () => {
  it("measures how many levels a subtree has", () => {
    expect(subtreeHeight(rows, rows[0])).toBe(3);
    expect(subtreeHeight(rows, rows[1])).toBe(2);
    expect(subtreeHeight(rows, rows[2])).toBe(1);
  });

  it("tells whether a node lies inside another node's subtree, itself included", () => {
    expect(isInSubtree(rows[0], rows[2])).toBe(true);
    expect(isInSubtree(rows[0], rows[0])).toBe(true);
    expect(isInSubtree(rows[0], rows[5])).toBe(false);
    expect(isInSubtree(rows[2], rows[0])).toBe(false);
  });
});
