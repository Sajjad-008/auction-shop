import { normalizeText } from "./normalize.js";
import { defaultRules, kindLabels } from "./rules.js";
import type { ModerationRules, ProhibitedKind } from "./rules.js";
import type { RulesProvider } from "./rulesProvider.js";

export type ModerationOutcome = "approved" | "rejected" | "needs_review";

export interface ModerationDecision {
  outcome: ModerationOutcome;
  reason: string | null;
}

export interface ModerationInput {
  title: string;
  description: string;
}

export interface ContentModerator {
  check(input: ModerationInput): Promise<ModerationDecision>;
}

const containsTerm = (paddedText: string, term: string): boolean => {
  const normalized = normalizeText(term);
  return normalized.length > 0 && paddedText.includes(` ${normalized} `);
};

export const createRuleBasedModerator = (
  source: ModerationRules | RulesProvider = defaultRules,
): ContentModerator => ({
  async check({ title, description }) {
    const rules = typeof source === "function" ? await source() : source;
    const text = ` ${normalizeText(`${title} ${description}`)} `;

    for (const kind of Object.keys(rules.strong) as ProhibitedKind[]) {
      if (rules.strong[kind].some((term) => containsTerm(text, term))) {
        return {
          outcome: "rejected",
          reason: `متن مزایده شامل موضوع ممنوع است (${kindLabels[kind]}).`,
        };
      }
    }

    if (rules.weak.some((term) => containsTerm(text, term))) {
      return {
        outcome: "needs_review",
        reason: "متن مزایده برای بررسی بیشتر به مدیر ارسال شد.",
      };
    }

    return { outcome: "approved", reason: null };
  },
});
