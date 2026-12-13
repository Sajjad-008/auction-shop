import { describe, expect, it, vi } from "vitest";
import { createLayeredModerator } from "./layered.js";
import type { ContentModerator, ModerationDecision } from "./moderator.js";

const input = { title: "کالای نمونه", description: "توضیحات کافی برای بررسی." };

const fixed = (
  decision: ModerationDecision,
): ContentModerator & { check: ReturnType<typeof vi.fn> } => ({
  check: vi.fn(async () => decision),
});

const approved = { outcome: "approved", reason: null } as const;
const review = { outcome: "needs_review", reason: "بررسی لازم است." } as const;
const rejected = { outcome: "rejected", reason: "محتوای ممنوع." } as const;

describe("layered moderator", () => {
  it("uses only the rules when no AI is configured", async () => {
    expect(await createLayeredModerator(fixed(approved)).check(input)).toEqual(
      approved,
    );
    expect(await createLayeredModerator(fixed(review)).check(input)).toEqual(
      review,
    );
  });

  it("does not call the AI when the rules already reject", async () => {
    const ai = fixed(approved);
    expect(
      await createLayeredModerator(fixed(rejected), ai).check(input),
    ).toEqual(rejected);
    expect(ai.check).not.toHaveBeenCalled();
  });

  it("lets the AI reject what the rules approved", async () => {
    const result = await createLayeredModerator(
      fixed(approved),
      fixed(rejected),
    ).check(input);
    expect(result).toEqual(rejected);
  });

  it("lets the AI send a doubtful listing to review", async () => {
    const result = await createLayeredModerator(
      fixed(approved),
      fixed(review),
    ).check(input);
    expect(result.outcome).toBe("needs_review");
  });

  it("never lets the AI relax a decision of the rules", async () => {
    const result = await createLayeredModerator(
      fixed(review),
      fixed(approved),
    ).check(input);
    expect(result).toEqual(review);
  });

  it("approves only when both agree", async () => {
    expect(
      await createLayeredModerator(fixed(approved), fixed(approved)).check(
        input,
      ),
    ).toEqual(approved);
  });

  it("falls back to review when the AI fails after the rules approved", async () => {
    const broken: ContentModerator = {
      check: async () => {
        throw new Error("provider down");
      },
    };
    const result = await createLayeredModerator(fixed(approved), broken).check(
      input,
    );
    expect(result.outcome).toBe("needs_review");
    expect(result.reason).toBeTruthy();
  });

  it("keeps the review decision of the rules when the AI fails", async () => {
    const broken: ContentModerator = {
      check: async () => {
        throw new Error("provider down");
      },
    };
    expect(
      await createLayeredModerator(fixed(review), broken).check(input),
    ).toEqual(review);
  });
});
