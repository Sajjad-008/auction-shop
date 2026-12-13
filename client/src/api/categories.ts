import { apiFetch } from "./client";
import type { AdminCategory, Category } from "../types";

export const listCategories = async (signal?: AbortSignal) =>
  (await apiFetch<{ categories: Category[] }>("/categories", { signal }))
    .categories;

export const adminListCategories = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: AdminCategory[] }>("/admin/categories", { signal }))
    .items;

export const createCategory = async (input: {
  name: string;
  slug?: string;
  parentSlug?: string | null;
}) =>
  (
    await apiFetch<{ category: AdminCategory }>("/admin/categories", {
      method: "POST",
      body: input,
    })
  ).category;

export const updateCategory = async (
  slug: string,
  patch: { name?: string; isActive?: boolean; position?: number },
) =>
  (
    await apiFetch<{ category: AdminCategory }>(`/admin/categories/${slug}`, {
      method: "PATCH",
      body: patch,
    })
  ).category;

export const moveCategory = async (slug: string, parentSlug: string | null) =>
  (
    await apiFetch<{ category: AdminCategory }>(
      `/admin/categories/${slug}/move`,
      {
        method: "POST",
        body: { parentSlug },
      },
    )
  ).category;

export const deleteCategory = (slug: string) =>
  apiFetch<void>(`/admin/categories/${slug}`, { method: "DELETE" });
