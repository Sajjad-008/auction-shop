import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database, Role, UserStatus } from "../../db/types.js";

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  created_at: Date;
}

export interface UserFilters {
  q?: string;
  role?: Role;
  status?: UserStatus;
  page: number;
  pageSize: number;
}

export interface UsersRepository {
  list(filters: UserFilters): Promise<{ rows: UserRecord[]; total: number }>;
  findById(id: number): Promise<UserRecord | undefined>;
  setStatus(id: number, from: UserStatus, to: UserStatus): Promise<boolean>;
}

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, "\\$&");

const columns = [
  "id",
  "name",
  "email",
  "role",
  "status",
  "created_at",
] as const;

export const createUsersRepository = (
  db: Kysely<Database>,
): UsersRepository => ({
  async list(filters) {
    let query = db.selectFrom("users");
    if (filters.q) {
      const pattern = `%${escapeLike(filters.q)}%`;
      query = query.where((eb) =>
        eb.or([eb("name", "ilike", pattern), eb("email", "ilike", pattern)]),
      );
    }
    if (filters.role) query = query.where("role", "=", filters.role);
    if (filters.status) query = query.where("status", "=", filters.status);

    const rows = await query
      .select([...columns])
      .orderBy("id", "desc")
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
      .execute();
    const counted = await query
      .select(sql<number>`count(*)`.as("total"))
      .executeTakeFirstOrThrow();
    return { rows, total: Number(counted.total) };
  },

  findById: (id) =>
    db
      .selectFrom("users")
      .select([...columns])
      .where("id", "=", id)
      .executeTakeFirst(),

  async setStatus(id, from, to) {
    const result = await db
      .updateTable("users")
      .set({ status: to })
      .where("id", "=", id)
      .where("status", "=", from)
      .executeTakeFirst();
    return Number(result.numUpdatedRows) > 0;
  },
});
