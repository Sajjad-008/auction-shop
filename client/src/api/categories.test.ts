import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import {
  adminListCategories,
  createCategory,
  deleteCategory,
  listCategories,
  moveCategory,
  updateCategory,
} from "./categories";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

const lastPath = () => vi.mocked(apiFetch).mock.calls[0][0];
const lastOptions = () => vi.mocked(apiFetch).mock.calls[0][1];

describe("category requests", () => {
  it("loads the public tree", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ categories: [{ slug: "art" }] });
    await expect(listCategories()).resolves.toEqual([{ slug: "art" }]);
    expect(lastPath()).toBe("/categories");
  });

  it("loads the administrator list", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ slug: "art" }] });
    await expect(adminListCategories()).resolves.toEqual([{ slug: "art" }]);
    expect(lastPath()).toBe("/admin/categories");
  });

  it("creates a category and unwraps it", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ category: { slug: "x" } });
    await expect(
      createCategory({ name: "دسته", parentSlug: "art" }),
    ).resolves.toEqual({ slug: "x" });
    expect(lastPath()).toBe("/admin/categories");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { name: "دسته", parentSlug: "art" },
    });
  });

  it("updates a category with PATCH", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ category: { slug: "art" } });
    await updateCategory("art", { isActive: false });
    expect(lastPath()).toBe("/admin/categories/art");
    expect(lastOptions()).toMatchObject({
      method: "PATCH",
      body: { isActive: false },
    });
  });

  it("moves a category, including to the root", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ category: { slug: "art" } });
    await moveCategory("art", null);
    expect(lastPath()).toBe("/admin/categories/art/move");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { parentSlug: null },
    });
  });

  it("deletes a category", async () => {
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    await deleteCategory("art");
    expect(lastPath()).toBe("/admin/categories/art");
    expect(lastOptions()).toMatchObject({ method: "DELETE" });
  });
});
