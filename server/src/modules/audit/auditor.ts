import type { AuditRepository } from "./repository.js";

export interface AuditEntryInput {
  actorId: number;
  action: string;
  targetType: string;
  targetId: number | null;
  detail?: string | null;
}

export interface Auditor {
  record(entry: AuditEntryInput): Promise<void>;
}

export const noopAuditor: Auditor = { async record() {} };

export const createAuditor = (
  repo: AuditRepository,
  onError?: (error: unknown) => void,
): Auditor => ({
  async record(entry) {
    try {
      await repo.insert(entry);
    } catch (error) {
      onError?.(error);
    }
  },
});
