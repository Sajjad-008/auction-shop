import { describe, expect, it } from "vitest";
import { createRoleSchema, updateRoleSchema } from "./schemas.js";

const valid = {
  key: "catalog_manager",
  name: "مدیر کاتالوگ",
  permissions: ["categories.manage"],
};

describe("createRoleSchema", () => {
  it("accepts a valid role and trims the text", () => {
    const result = createRoleSchema.parse({
      ...valid,
      name: "  مدیر کاتالوگ  ",
      description: " توضیح ",
    });
    expect(result).toMatchObject({
      key: "catalog_manager",
      name: "مدیر کاتالوگ",
      description: "توضیح",
    });
  });

  it("defaults to no permissions", () => {
    expect(
      createRoleSchema.parse({ key: "empty_role", name: "نقش خالی" })
        .permissions,
    ).toEqual([]);
  });

  it("rejects unsafe keys", () => {
    for (const key of [
      "A",
      "Admin",
      "1abc",
      "a b",
      "x",
      "a".repeat(31),
      "نقش",
    ]) {
      expect(createRoleSchema.safeParse({ ...valid, key }).success).toBe(false);
    }
  });

  it("rejects a short name, a long description and a bad permission list", () => {
    expect(createRoleSchema.safeParse({ ...valid, name: "ن" }).success).toBe(
      false,
    );
    expect(
      createRoleSchema.safeParse({ ...valid, description: "ا".repeat(201) })
        .success,
    ).toBe(false);
    expect(
      createRoleSchema.safeParse({ ...valid, permissions: "categories.manage" })
        .success,
    ).toBe(false);
  });
});

describe("updateRoleSchema", () => {
  it("accepts any single field", () => {
    expect(updateRoleSchema.safeParse({ name: "نام تازه" }).success).toBe(true);
    expect(updateRoleSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateRoleSchema.safeParse({ permissions: [] }).success).toBe(true);
  });

  it("rejects an empty update and a non-boolean flag", () => {
    expect(updateRoleSchema.safeParse({}).success).toBe(false);
    expect(updateRoleSchema.safeParse({ isActive: "no" }).success).toBe(false);
  });
});
