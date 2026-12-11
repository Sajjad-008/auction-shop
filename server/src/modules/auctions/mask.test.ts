import { describe, expect, it } from "vitest";
import { maskName } from "./mask.js";

describe("maskName", () => {
  it("keeps only the first and last letters", () => {
    expect(maskName("علی رضایی")).toBe("ع***ی");
  });

  it("trims surrounding spaces", () => {
    expect(maskName("  مریم احمدی  ")).toBe("م***ی");
  });

  it("handles a single letter", () => {
    expect(maskName("ع")).toBe("ع***");
  });

  it("handles an empty name", () => {
    expect(maskName("   ")).toBe("***");
  });
});
