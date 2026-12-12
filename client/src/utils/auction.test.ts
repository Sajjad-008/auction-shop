import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatToman,
  getCurrentPrice,
  isEnded,
  timeAgo,
  toEnglishDigits,
} from "./auction";
import { NOW, makeAuction, minutesFromNow } from "../test/fixtures";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getCurrentPrice", () => {
  it("returns the price reported by the server", () => {
    expect(getCurrentPrice(makeAuction({ currentPrice: 1_300_000 }))).toBe(
      1_300_000,
    );
  });
});

describe("isEnded", () => {
  it("is false before the end time", () => {
    expect(isEnded(makeAuction({ endAt: minutesFromNow(1) }))).toBe(false);
  });

  it("is true exactly at the end time", () => {
    expect(isEnded(makeAuction({ endAt: minutesFromNow(0) }))).toBe(true);
  });

  it("is true after the end time", () => {
    expect(isEnded(makeAuction({ endAt: minutesFromNow(-1) }))).toBe(true);
  });

  it("is false for an auction that has no end time yet", () => {
    expect(
      isEnded(makeAuction({ endAt: null, status: "pending_review" })),
    ).toBe(false);
  });

  it("accepts an explicit time", () => {
    const auction = makeAuction({ endAt: minutesFromNow(30) });
    expect(isEnded(auction, NOW.getTime() + 31 * 60_000)).toBe(true);
    expect(isEnded(auction, NOW.getTime())).toBe(false);
  });
});

describe("toEnglishDigits", () => {
  it("converts Persian digits and drops separators", () => {
    expect(toEnglishDigits("۱۲٬۵۰۰")).toBe("12500");
  });

  it("converts Arabic-Indic digits", () => {
    expect(toEnglishDigits("١٢٣")).toBe("123");
  });

  it("removes everything that is not a digit", () => {
    expect(toEnglishDigits("ab12 c3")).toBe("123");
  });
});

describe("formatToman", () => {
  it("formats zero with a Persian digit and the currency word", () => {
    expect(formatToman(0)).toBe("۰ تومان");
  });

  it("uses Persian digits for larger amounts", () => {
    const text = formatToman(1_500_000);
    expect(text).toContain("۱");
    expect(text.endsWith("تومان")).toBe(true);
  });
});

describe("timeAgo", () => {
  it('says "just now" for the current moment', () => {
    expect(timeAgo(minutesFromNow(0))).toBe("همین الان");
  });

  it("uses minutes under an hour", () => {
    expect(timeAgo(minutesFromNow(-5))).toMatch(/دقیقه پیش$/);
  });

  it("uses hours under a day", () => {
    expect(timeAgo(minutesFromNow(-120))).toMatch(/ساعت پیش$/);
  });

  it("uses days beyond a day", () => {
    expect(timeAgo(minutesFromNow(-3 * 24 * 60))).toMatch(/روز پیش$/);
  });
});
