import { messages } from "../../errors.js";
import type {
  ContentModerator,
  ModerationDecision,
  ModerationOutcome,
} from "./moderator.js";

const rank: Record<ModerationOutcome, number> = {
  approved: 0,
  needs_review: 1,
  rejected: 2,
};

export const createLayeredModerator = (
  rules: ContentModerator,
  ai?: ContentModerator,
): ContentModerator => ({
  async check(input) {
    const first = await rules.check(input);
    if (!ai || first.outcome === "rejected") return first;

    let second: ModerationDecision;
    try {
      second = await ai.check(input);
    } catch {
      return first.outcome === "approved"
        ? { outcome: "needs_review", reason: messages.moderationUnavailable }
        : first;
    }

    return rank[second.outcome] > rank[first.outcome] ? second : first;
  },
});
