import { AppError, messages } from "../../errors.js";
import type { Auditor } from "../audit/auditor.js";
import { noopAuditor } from "../audit/auditor.js";
import type { PublicUser } from "../identity/service.js";
import { normalizeText } from "./normalize.js";
import type { TermsRepository } from "./termsRepository.js";
import type { TermKind } from "../../db/types.js";

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code: unknown }).code === "23505";

export const createTermsService = (
  repo: TermsRepository,
  options: { provider?: { invalidate(): void }; auditor?: Auditor } = {},
) => {
  const auditor = options.auditor ?? noopAuditor;

  return {
    list: () => repo.list(),

    async add(admin: PublicUser, input: { kind: TermKind; term: string }) {
      const normalized = normalizeText(input.term);
      if (normalized.length < 2) {
        throw new AppError(422, "VALIDATION_ERROR", messages.validation, {
          term: "عبارت باید حداقل دو حرف یا رقم داشته باشد.",
        });
      }
      try {
        const created = await repo.insert({
          kind: input.kind,
          term: input.term,
          normalized,
          adminId: admin.id,
        });
        options.provider?.invalidate();
        await auditor.record({
          actorId: admin.id,
          action: "moderation.term.add",
          targetType: "moderation_term",
          targetId: created.id,
          detail: `${input.kind}: ${input.term}`,
        });
        return created;
      } catch (error) {
        if (isUniqueViolation(error))
          throw new AppError(409, "TERM_EXISTS", messages.termExists);
        throw error;
      }
    },

    async remove(admin: PublicUser, id: number): Promise<void> {
      const removed = await repo.remove(id);
      if (!removed)
        throw new AppError(404, "TERM_NOT_FOUND", messages.termNotFound);
      options.provider?.invalidate();
      await auditor.record({
        actorId: admin.id,
        action: "moderation.term.remove",
        targetType: "moderation_term",
        targetId: id,
        detail: `${removed.kind}: ${removed.term}`,
      });
    },
  };
};

export type TermsService = ReturnType<typeof createTermsService>;
