import type { AuditRepository } from "./repository.js";

export const createAuditService = (repo: AuditRepository) => ({
  async list() {
    return (await repo.list(100)).map((r) => ({
      id: r.id,
      actorName: r.actor_name,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      detail: r.detail,
      at: r.created_at.toISOString(),
    }));
  },
});

export type AuditService = ReturnType<typeof createAuditService>;
