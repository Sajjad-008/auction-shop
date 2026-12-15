import { describe, expect, it } from "vitest";
import {
  buildTree,
  findCategory,
  getBreadcrumb,
  getDescendantSlugs,
  isLeaf,
  leafOptions,
  reorderSiblings,
} from "./categoryTree";
import { sampleCategories as list } from "../test/categories";

describe("buildTree", () => {
  it("nests children under their parents and keeps the server order", () => {
    const tree = buildTree(list);
    expect(tree.map((n) => n.slug)).toEqual(["electronics", "art"]);
    expect(tree[0].children.map((n) => n.slug)).toEqual(["mobile", "cameras"]);
    expect(tree[0].children[0].children.map((n) => n.slug)).toEqual([
      "phones",
      "tablets",
    ]);
  });

  it("treats a category whose parent is missing as a root", () => {
    const tree = buildTree([
      { slug: "x", name: "یتیم", parentSlug: "gone", depth: 2, count: 0 },
    ]);
    expect(tree.map((n) => n.slug)).toEqual(["x"]);
  });

  it("returns an empty tree for an empty list", () => {
    expect(buildTree([])).toEqual([]);
  });
});

describe("findCategory and getBreadcrumb", () => {
  it("finds a category by slug", () => {
    expect(findCategory(list, "phones")?.name).toBe("گوشی موبایل");
    expect(findCategory(list, "nope")).toBeUndefined();
  });

  it("returns the path from the root to the category", () => {
    expect(getBreadcrumb(list, "phones").map((c) => c.slug)).toEqual([
      "electronics",
      "mobile",
      "phones",
    ]);
    expect(getBreadcrumb(list, "art").map((c) => c.slug)).toEqual(["art"]);
  });

  it("returns an empty path for an unknown category", () => {
    expect(getBreadcrumb(list, "nope")).toEqual([]);
  });

  it("does not loop forever on broken data", () => {
    const loop = [
      { slug: "a", name: "الف", parentSlug: "b", depth: 1, count: 0 },
      { slug: "b", name: "ب", parentSlug: "a", depth: 1, count: 0 },
    ];
    expect(getBreadcrumb(loop, "a").length).toBeLessThanOrEqual(10);
  });
});

describe("getDescendantSlugs and isLeaf", () => {
  it("includes the category itself and every descendant", () => {
    expect(getDescendantSlugs(list, "mobile").sort()).toEqual([
      "mobile",
      "phones",
      "tablets",
    ]);
    expect(getDescendantSlugs(list, "electronics")).toHaveLength(5);
    expect(getDescendantSlugs(list, "art")).toEqual(["art"]);
  });

  it("tells leaves from parents", () => {
    expect(isLeaf(list, "phones")).toBe(true);
    expect(isLeaf(list, "mobile")).toBe(false);
    expect(isLeaf(list, "unknown")).toBe(false);
  });
});

describe("leafOptions", () => {
  it("lists only leaves, labelled with their full path", () => {
    expect(leafOptions(list)).toEqual([
      { slug: "phones", label: "الکترونیک › موبایل و تبلت › گوشی موبایل" },
      { slug: "tablets", label: "الکترونیک › موبایل و تبلت › تبلت" },
      { slug: "cameras", label: "الکترونیک › دوربین" },
      { slug: "art", label: "هنر" },
    ]);
  });
});

describe("reorderSiblings", () => {
  const items = [
    { slug: "a", parentSlug: null, position: 1 },
    { slug: "b", parentSlug: null, position: 2 },
    { slug: "c", parentSlug: null, position: 3 },
    { slug: "a1", parentSlug: "a", position: 1 },
    { slug: "a2", parentSlug: "a", position: 2 },
  ];

  it("swaps a category with its neighbour and renumbers only what changed", () => {
    expect(reorderSiblings(items, "b", "up")).toEqual([
      { slug: "b", position: 1 },
      { slug: "a", position: 2 },
    ]);

    expect(reorderSiblings(items, "b", "down")).toEqual([
      { slug: "c", position: 2 },
      { slug: "b", position: 3 },
    ]);
  });

  it("does nothing at the edges and for unknown categories", () => {
    expect(reorderSiblings(items, "a", "up")).toEqual([]);
    expect(reorderSiblings(items, "c", "down")).toEqual([]);
    expect(reorderSiblings(items, "nope", "up")).toEqual([]);
  });

  it("only considers siblings under the same parent", () => {
    expect(reorderSiblings(items, "a2", "up")).toEqual([
      { slug: "a2", position: 1 },
      { slug: "a1", position: 2 },
    ]);

    expect(reorderSiblings(items, "a2", "down")).toEqual([]);
  });

  it("repairs duplicate and gapped positions while moving", () => {
    const messy = [
      { slug: "x", parentSlug: null, position: 5 },
      { slug: "y", parentSlug: null, position: 5 },
      { slug: "z", parentSlug: null, position: 40 },
    ];

    expect(reorderSiblings(messy, "z", "up")).toEqual([
      { slug: "x", position: 1 },
      { slug: "z", position: 2 },
      { slug: "y", position: 3 },
    ]);
  });
});
