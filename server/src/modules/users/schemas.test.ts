import { describe, expect, it } from "vitest";
import { suspendSchema, userListQuerySchema } from "./schemas.js";

describe("suspendSchema", () => {
  it("needs a reason of 3 to 300 characters and trims it", () => {
    expect(suspendSchema.parse({ reason: "  رفتار مشکوک  " }).reason).toBe(
      "رفتار مشکوک",
    );
    expect(suspendSchema.safeParse({}).success).toBe(false);
    expect(suspendSchema.safeParse({ reason: "ab" }).success).toBe(false);
    expect(suspendSchema.safeParse({ reason: "ا".repeat(301) }).success).toBe(
      false,
    );
  });
});

describe("userListQuerySchema", () => {
  it("applies defaults and reads numbers from text", () => {
    expect(userListQuerySchema.parse({})).toMatchObject({
      page: 1,
      pageSize: 20,
    });

    expect(
      userListQuerySchema.parse({ page: "2", pageSize: "5" }),
    ).toMatchObject({ page: 2, pageSize: 5 });
  });

  it("rejects unknown roles and statuses, and page sizes above fifty", () => {
    expect(userListQuerySchema.safeParse({ role: "Bad Role!" }).success).toBe(
      false,
    );

    expect(userListQuerySchema.safeParse({ status: "deleted" }).success).toBe(
      false,
    );

    expect(userListQuerySchema.safeParse({ pageSize: "51" }).success).toBe(
      false,
    );

    expect(userListQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });
});
