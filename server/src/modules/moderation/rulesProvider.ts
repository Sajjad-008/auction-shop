import type { ModerationRules } from "./rules.js";
import type { TermsRepository } from "./termsRepository.js";

export type RulesProvider = () => Promise<ModerationRules>;
export type CachedRulesProvider = RulesProvider & { invalidate(): void };

export const termsToRules = (
  records: Awaited<ReturnType<TermsRepository["list"]>>,
): ModerationRules => {
  const rules: ModerationRules = {
    strong: { weapons: [], drugs: [], adult: [], illegal: [] },
    weak: [],
  };
  for (const record of records) {
    if (record.kind === "weak") rules.weak.push(record.term);
    else rules.strong[record.kind].push(record.term);
  }
  return rules;
};

export const createCachedRulesProvider = (
  repo: Pick<TermsRepository, "list">,
  ttlMs = 30_000,
  clock: () => number = Date.now,
): CachedRulesProvider => {
  let cache: ModerationRules | undefined;
  let loadedAt = 0;

  const load: RulesProvider = async () => {
    if (cache && clock() - loadedAt < ttlMs) return cache;
    cache = termsToRules(await repo.list());
    loadedAt = clock();
    return cache;
  };

  return Object.assign(load, {
    invalidate: () => {
      cache = undefined;
    },
  });
};
