import type { Kysely } from "kysely";
import type { Database } from "../../db/types.js";
import type { AuditEntryInput } from "./auditor.js";

export interface AuditRecord {
  id: number;
  actor_name: string;
  action: string;
  target_type: string;
  target_id: number | null;
  detail: string | null;
  created_at: Date;
}

export interface AuditRepository {
  insert(entry: AuditEntryInput): Promise<void>;
  list(limit: number): Promise<AuditRecord[]>;
}

export const createAuditRepository = (
  db: Kysely<Database>,
): AuditRepository => ({
  async insert(entry) {
    await db
      .insertInto("audit_log")
      .values({
        actor_id: entry.actorId,
        action: entry.action,
        target_type: entry.targetType,
        target_id: entry.targetId,
        detail: entry.detail ?? null,
      })
      .execute();
  },

  list: (limit) =>
    db
      .selectFrom("audit_log as l")
      .innerJoin("users as u", "u.id", "l.actor_id")
      .select([
        "l.id",
        "u.name as actor_name",
        "l.action",
        "l.target_type",
        "l.target_id",
        "l.detail",
        "l.created_at",
      ])
      .orderBy("l.id", "desc")
      .limit(limit)
      .execute(),
});
