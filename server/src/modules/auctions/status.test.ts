import { describe, expect, it } from "vitest";
import { computeMyStatus } from "./status.js";

describe("computeMyStatus", () => {
  it('is "leading" while I hold the top bid in a running auction', () => {
    expect(computeMyStatus({ isHighest: true, ended: false })).toBe("leading");
  });

  it('is "outbid" when someone else holds the top bid in a running auction', () => {
    expect(computeMyStatus({ isHighest: false, ended: false })).toBe("outbid");
  });

  it('is "won" when I held the top bid at the end', () => {
    expect(computeMyStatus({ isHighest: true, ended: true })).toBe("won");
  });

  it('is "lost" when someone else held the top bid at the end', () => {
    expect(computeMyStatus({ isHighest: false, ended: true })).toBe("lost");
  });
});
