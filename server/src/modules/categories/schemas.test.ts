import { describe, expect, it } from "vitest";
import {
  createCategorySchema,
  moveCategorySchema,
  updateCategorySchema,
} from "./schemas.js";

describe("createCategorySchema", () => {
  it("accepts a name alone and trims it", () => {
    expect(createCategorySchema.parse({ name: "  کتاب‌های درسی " }).name).toBe(
      "کتاب‌های درسی",
    );
  });

  it("accepts a slug and a parent", () => {
    const result = createCategorySchema.parse({
      name: "تبلت",
      slug: "tablets-2",
      parentSlug: "mobile",
    });
    expect(result).toMatchObject({ slug: "tablets-2", parentSlug: "mobile" });
  });

  it("accepts a null parent", () => {
    expect(
      createCategorySchema.safeParse({ name: "ورزش", parentSlug: null })
        .success,
    ).toBe(true);
  });

  it("rejects a short name and unsafe slugs", () => {
    expect(createCategorySchema.safeParse({ name: "a" }).success).toBe(false);
    for (const slug of ["A", "سلام", "a b", "-a", "a-", "a--b", "x"]) {
      expect(
        createCategorySchema.safeParse({ name: "دسته", slug }).success,
      ).toBe(false);
    }
  });
});

describe("updateCategorySchema", () => {
  it("accepts any single field", () => {
    expect(updateCategorySchema.safeParse({ name: "نام تازه" }).success).toBe(
      true,
    );
    expect(updateCategorySchema.safeParse({ isActive: false }).success).toBe(
      true,
    );
    expect(updateCategorySchema.safeParse({ position: 3 }).success).toBe(true);
  });

  it("rejects an empty update and invalid values", () => {
    expect(updateCategorySchema.safeParse({}).success).toBe(false);
    expect(updateCategorySchema.safeParse({ isActive: "no" }).success).toBe(
      false,
    );
    expect(updateCategorySchema.safeParse({ position: -1 }).success).toBe(
      false,
    );
  });
});

describe("moveCategorySchema", () => {
  it("requires the parent to be a slug or null", () => {
    expect(moveCategorySchema.safeParse({ parentSlug: "mobile" }).success).toBe(
      true,
    );
    expect(moveCategorySchema.safeParse({ parentSlug: null }).success).toBe(
      true,
    );
    expect(moveCategorySchema.safeParse({}).success).toBe(false);
  });
});
