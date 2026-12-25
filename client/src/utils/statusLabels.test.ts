import { describe, expect, it } from "vitest";
import {
  auctionStatusLabels,
  countOf,
  labelOf,
  orderStatusLabels,
} from "./statusLabels";

describe("statusLabels", () => {
  it("translates known statuses and falls back to the raw key", () => {
    expect(labelOf(auctionStatusLabels, "running")).toBe("در جریان");
    expect(labelOf(orderStatusLabels, "awaiting_payment")).toBe(
      "در انتظار پرداخت",
    );
    expect(labelOf(orderStatusLabels, "something_new")).toBe("something_new");
  });

  it("reads a count and treats a missing key as zero", () => {
    expect(countOf([{ key: "running", n: 4 }], "running")).toBe(4);
    expect(countOf([], "running")).toBe(0);
  });
});
