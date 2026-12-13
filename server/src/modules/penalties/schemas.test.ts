import { describe, expect, it } from "vitest";
import { waiveSchema } from "./schemas.js";

describe("waiveSchema", () => {
  it("accepts a reason and trims it", () => {
    expect(waiveSchema.parse({ reason: "  اشتباه سیستمی  " }).reason).toBe(
      "اشتباه سیستمی",
    );
  });

  it("rejects a missing, short or very long reason", () => {
    expect(waiveSchema.safeParse({}).success).toBe(false);
    expect(waiveSchema.safeParse({ reason: "ab" }).success).toBe(false);
    expect(waiveSchema.safeParse({ reason: "ا".repeat(301) }).success).toBe(
      false,
    );
  });
});
