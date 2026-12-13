import type { Category } from "../types";

const c = (
  slug: string,
  name: string,
  parentSlug: string | null,
  depth: number,
  count: number,
): Category => ({ slug, name, parentSlug, depth, count });

export const sampleCategories: Category[] = [
  c("electronics", "الکترونیک", null, 1, 12),
  c("mobile", "موبایل و تبلت", "electronics", 2, 7),
  c("phones", "گوشی موبایل", "mobile", 3, 5),
  c("tablets", "تبلت", "mobile", 3, 2),
  c("cameras", "دوربین", "electronics", 2, 5),
  c("art", "هنر", null, 1, 3),
];
