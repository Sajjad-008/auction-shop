import { describe, expect, it, vi } from "vitest";
import { createRuleBasedModerator } from "./moderator.js";
import { createCachedRulesProvider, termsToRules } from "./rulesProvider.js";
import type { TermRecord } from "./termsRepository.js";
import { addTermSchema } from "./termsSchemas.js";

const records: TermRecord[] = [
  { id: 1, kind: "weapons", term: "اسلحه" },
  { id: 2, kind: "weapons", term: "gun" },
  { id: 3, kind: "drugs", term: "هروئین" },
  { id: 4, kind: "weak", term: "شمشیر" },
];

describe("termsToRules", () => {
  it("groups terms by kind and keeps the weak terms apart", () => {
    const rules = termsToRules(records);
    expect(rules.strong.weapons).toEqual(["اسلحه", "gun"]);
    expect(rules.strong.drugs).toEqual(["هروئین"]);
    expect(rules.strong.adult).toEqual([]);
    expect(rules.weak).toEqual(["شمشیر"]);
  });
});

describe("createCachedRulesProvider", () => {
  it("reads the repository once within the time-to-live and again after it", async () => {
    const list = vi.fn(async () => records);
    let clock = 0;
    const provider = createCachedRulesProvider({ list }, 1000, () => clock);
    await provider();
    await provider();
    expect(list).toHaveBeenCalledTimes(1);
    clock = 1001;
    await provider();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("reads again at once after being invalidated", async () => {
    const list = vi.fn(async () => records);
    const provider = createCachedRulesProvider({ list }, 60_000, () => 0);
    await provider();
    provider.invalidate();
    await provider();
    expect(list).toHaveBeenCalledTimes(2);
  });
});

describe("a moderator fed by the provider", () => {
  it("follows changes of the term list after the cache is refreshed", async () => {
    let current: TermRecord[] = [...records];
    const provider = createCachedRulesProvider(
      { list: async () => current },
      60_000,
      () => 0,
    );
    const moderator = createRuleBasedModerator(provider);
    const input = {
      title: "فروش کالای نمونه جدید",
      description: "توضیحات کافی برای این کالا",
    };

    expect((await moderator.check(input)).outcome).toBe("approved");
    current = [...current, { id: 9, kind: "illegal", term: "نمونه جدید" }];
    expect((await moderator.check(input)).outcome).toBe("approved");
    provider.invalidate();
    expect((await moderator.check(input)).outcome).toBe("rejected");
  });
});

describe("addTermSchema", () => {
  it("accepts a known kind and a trimmed term", () => {
    expect(addTermSchema.parse({ kind: "weak", term: "  خنجر  " })).toEqual({
      kind: "weak",
      term: "خنجر",
    });
  });

  it("rejects an unknown kind, a short term and a very long term", () => {
    expect(
      addTermSchema.safeParse({ kind: "other", term: "خنجر" }).success,
    ).toBe(false);
    expect(addTermSchema.safeParse({ kind: "weak", term: "ا" }).success).toBe(
      false,
    );
    expect(
      addTermSchema.safeParse({ kind: "weak", term: "ا".repeat(61) }).success,
    ).toBe(false);
  });
});
