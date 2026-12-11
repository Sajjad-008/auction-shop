import { describe, expect, it } from "vitest";
import { IDEMPOTENCY_KEY_PATTERN, placeBidSchema } from "./schemas.js";

describe("placeBidSchema", () => {
  it("accepts a positive integer amount", () => {
    expect(placeBidSchema.parse({ amount: 1_500_000 }).amount).toBe(1_500_000);
  });

  it("rejects text, fractions, zero, negatives and huge numbers", () => {
    for (const amount of ["1000000", 1.5, 0, -10, 10 ** 12, undefined, null]) {
      expect(placeBidSchema.safeParse({ amount }).success).toBe(false);
    }
  });
});

describe("IDEMPOTENCY_KEY_PATTERN", () => {
  it("accepts UUID-like keys", () => {
    expect(
      IDEMPOTENCY_KEY_PATTERN.test("3f2b8a52-1c4e-4d4e-9a77-0d8f6b2c1e11"),
    ).toBe(true);
    expect(IDEMPOTENCY_KEY_PATTERN.test("abc12345")).toBe(true);
  });

  it("rejects short keys and keys with unsafe characters", () => {
    expect(IDEMPOTENCY_KEY_PATTERN.test("short")).toBe(false);
    expect(IDEMPOTENCY_KEY_PATTERN.test("bad key with spaces")).toBe(false);
    expect(IDEMPOTENCY_KEY_PATTERN.test("x".repeat(101))).toBe(false);
  });
});
