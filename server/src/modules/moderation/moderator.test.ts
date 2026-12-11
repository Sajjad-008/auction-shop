import { describe, expect, it } from "vitest";
import { createRuleBasedModerator } from "./moderator.js";

const moderator = createRuleBasedModerator();
const check = (
  title: string,
  description = "توضیحات معمولی درباره‌ی یک کالای سالم و تمیز.",
) => moderator.check({ title, description });

describe("rule-based moderator", () => {
  it("approves clean text", async () => {
    const decision = await check("ساعت مچی کلاسیک رترو");
    expect(decision).toEqual({ outcome: "approved", reason: null });
  });

  it("rejects a Persian prohibited term in the title", async () => {
    const decision = await check("فروش اسلحه کلت");
    expect(decision.outcome).toBe("rejected");
    expect(decision.reason).toBeTruthy();
  });

  it("rejects a prohibited term in the description", async () => {
    const decision = await check(
      "کالای نمونه",
      "این کالا شامل فشنگ و مهمات است.",
    );
    expect(decision.outcome).toBe("rejected");
  });

  it("rejects English terms regardless of letter case", async () => {
    expect((await check("Vintage PISTOL for sale")).outcome).toBe("rejected");
  });

  it("matches Arabic letter variants", async () => {
    expect((await check("كلت قدیمی")).outcome).toBe("rejected");
  });

  it("ignores punctuation and zero-width characters between words", async () => {
    expect((await check("اسلحه‌ی سرد!")).outcome).toBe("rejected");
  });

  it("does not match inside longer words", async () => {
    expect((await check("begun to start")).outcome).toBe("approved");
  });

  it("sends weak terms to review", async () => {
    const decision = await check("شمشیر تزئینی عتیقه");
    expect(decision.outcome).toBe("needs_review");
    expect(decision.reason).toBeTruthy();
  });

  it("prefers rejection over review", async () => {
    expect((await check("چاقو و فشنگ")).outcome).toBe("rejected");
  });

  it("names the kind of violation but not the matched word", async () => {
    const decision = await check("فروش کلت");
    expect(decision.reason).toContain("سلاح");
    expect(decision.reason).not.toContain("کلت");
  });

  it("works with custom rules", async () => {
    const custom = createRuleBasedModerator({
      strong: { weapons: [], drugs: [], adult: [], illegal: ["ممنوع"] },
      weak: [],
    });
    expect(
      (await custom.check({ title: "کالای ممنوع", description: "x" })).outcome,
    ).toBe("rejected");
    expect(
      (await custom.check({ title: "کالای عادی", description: "x" })).outcome,
    ).toBe("approved");
  });
});
