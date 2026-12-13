import { describe, expect, it } from "vitest";
import { computeFine } from "./fine.js";

const policy = { min: 100_000, max: 10_000_000 };

describe("computeFine", () => {
  it("charges 10% on the first default", () => {
    expect(computeFine(5_000_000, 0, policy)).toEqual({
      ratePercent: 10,
      amount: 500_000,
      suspend: false,
    });
  });

  it("charges 20% on the second default", () => {
    expect(computeFine(5_000_000, 1, policy)).toEqual({
      ratePercent: 20,
      amount: 1_000_000,
      suspend: false,
    });
  });

  it("charges 20% and suspends the account on the third default and later", () => {
    expect(computeFine(5_000_000, 2, policy)).toEqual({
      ratePercent: 20,
      amount: 1_000_000,
      suspend: true,
    });
    expect(computeFine(5_000_000, 7, policy).suspend).toBe(true);
  });

  it("applies the minimum fine", () => {
    expect(computeFine(400_000, 0, policy).amount).toBe(100_000);
  });

  it("applies the maximum fine", () => {
    expect(computeFine(500_000_000, 0, policy).amount).toBe(10_000_000);
  });

  it("never charges more than the winning amount", () => {
    expect(computeFine(60_000, 0, policy).amount).toBe(60_000);
  });

  it("rounds to a whole number of Toman", () => {
    expect(computeFine(1_234_567, 0, policy).amount).toBe(123_457);
  });
});
