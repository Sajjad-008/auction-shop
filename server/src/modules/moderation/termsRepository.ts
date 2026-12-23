import type { Kysely } from "kysely";
import type { Database, TermKind } from "../../db/types.js";

export interface TermRecord {
  id: number;
  kind: TermKind;
  term: string;
}

export interface TermsRepository {
  list(): Promise<TermRecord[]>;
  insert(input: {
    kind: TermKind;
    term: string;
    normalized: string;
    adminId: number;
  }): Promise<TermRecord>;
  remove(id: number): Promise<TermRecord | undefined>;
}

export const createTermsRepository = (
  db: Kysely<Database>,
): TermsRepository => ({
  list: () =>
    db
      .selectFrom("moderation_terms")
      .select(["id", "kind", "term"])
      .orderBy("kind")
      .orderBy("id")
      .execute(),

  insert: ({ kind, term, normalized, adminId }) =>
    db
      .insertInto("moderation_terms")
      .values({ kind, term, normalized, created_by: adminId })
      .returning(["id", "kind", "term"])
      .executeTakeFirstOrThrow(),

  remove: (id) =>
    db
      .deleteFrom("moderation_terms")
      .where("id", "=", id)
      .returning(["id", "kind", "term"])
      .executeTakeFirst(),
});
