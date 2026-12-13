import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { CategoryRow, Database } from "../../db/types.js";

export interface CategoriesRepository {
  listAll(): Promise<CategoryRow[]>;
  publicCounts(): Promise<Map<number, number>>;
  totalCounts(): Promise<Map<number, number>>;
  insert(input: {
    slug: string;
    name: string;
    parent?: CategoryRow;
  }): Promise<void>;
  update(
    id: number,
    patch: { name?: string; isActive?: boolean; position?: number },
  ): Promise<void>;
  move(node: CategoryRow, parent?: CategoryRow): Promise<void>;
  remove(id: number): Promise<void>;
}

export const createCategoriesRepository = (
  db: Kysely<Database>,
): CategoriesRepository => {
  const toMap = (
    rows: { category_id: number; n: number | string }[],
  ): Map<number, number> =>
    new Map(rows.map((row) => [row.category_id, Number(row.n)]));

  return {
    listAll: () =>
      db
        .selectFrom("categories")
        .selectAll()
        .orderBy("position")
        .orderBy("id")
        .execute(),

    async publicCounts() {
      const rows = await db
        .selectFrom("auctions")
        .select(["category_id", sql<number>`count(*)`.as("n")])
        .where("status", "=", "running")
        .where("hidden_at", "is", null)
        .groupBy("category_id")
        .execute();
      return toMap(rows);
    },

    async totalCounts() {
      const rows = await db
        .selectFrom("auctions")
        .select(["category_id", sql<number>`count(*)`.as("n")])
        .groupBy("category_id")
        .execute();
      return toMap(rows);
    },

    async insert({ slug, name, parent }) {
      await db.transaction().execute(async (trx) => {
        let siblings = trx
          .selectFrom("categories")
          .select(sql<number>`coalesce(max(position), 0)`.as("top"));
        siblings = parent
          ? siblings.where("parent_id", "=", parent.id)
          : siblings.where("parent_id", "is", null);
        const { top } = await siblings.executeTakeFirstOrThrow();

        const row = await trx
          .insertInto("categories")
          .values({
            slug,
            name,
            parent_id: parent?.id ?? null,
            position: Number(top) + 1,
            depth: (parent?.depth ?? 0) + 1,
            path: "",
          })
          .returning("id")
          .executeTakeFirstOrThrow();

        await trx
          .updateTable("categories")
          .set({ path: `${parent?.path ?? "/"}${row.id}/` })
          .where("id", "=", row.id)
          .execute();
      });
    },

    async update(id, patch) {
      await db
        .updateTable("categories")
        .set({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.isActive !== undefined
            ? { is_active: patch.isActive }
            : {}),
          ...(patch.position !== undefined ? { position: patch.position } : {}),
        })
        .where("id", "=", id)
        .execute();
    },

    async move(node, parent) {
      await db.transaction().execute(async (trx) => {
        let siblings = trx
          .selectFrom("categories")
          .select(sql<number>`coalesce(max(position), 0)`.as("top"));
        siblings = parent
          ? siblings.where("parent_id", "=", parent.id)
          : siblings.where("parent_id", "is", null);
        const { top } = await siblings.executeTakeFirstOrThrow();

        const oldPath = node.path;
        const newPath = `${parent?.path ?? "/"}${node.id}/`;
        const delta = (parent?.depth ?? 0) + 1 - node.depth;

        await trx
          .updateTable("categories")
          .set({ parent_id: parent?.id ?? null, position: Number(top) + 1 })
          .where("id", "=", node.id)
          .execute();

        await sql`
          update categories
          set path = ${newPath} || substr(path, ${oldPath.length + 1}),
              depth = depth + ${delta}
          where path like ${`${oldPath}%`}
        `.execute(trx);
      });
    },

    async remove(id) {
      await db.deleteFrom("categories").where("id", "=", id).execute();
    },
  };
};
