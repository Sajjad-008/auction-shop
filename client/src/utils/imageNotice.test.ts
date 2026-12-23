import { describe, expect, it } from "vitest";
import { summarizeImageStatuses } from "./imageNotice";

describe("summarizeImageStatuses", () => {
  it("says nothing when every image is approved or there are none", () => {
    expect(summarizeImageStatuses([])).toBe("");
    expect(summarizeImageStatuses(["approved", "approved"])).toBe("");
  });

  it("counts images waiting for review, in Persian digits", () => {
    const text = summarizeImageStatuses(["approved", "pending", "pending"]);
    expect(text).toContain("۲ تصویر در انتظار بررسی");
    expect(text).not.toContain("رد شده");
  });

  it("counts rejected images and combines both messages", () => {
    const text = summarizeImageStatuses(["pending", "rejected"]);
    expect(text).toContain("۱ تصویر در انتظار بررسی");
    expect(text).toContain("۱ تصویر رد شده");
  });

  it("ignores unknown values", () => {
    expect(summarizeImageStatuses([undefined as never])).toBe("");
  });
});
