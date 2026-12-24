import type { Kysely } from "kysely";
import type { Database, Role, UserRow } from "../../db/types.js";

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface SessionRecord {
  userId: number;
  expiresAt: Date;
}

export interface AccessInfo {
  roles: string[];
  permissions: string[];
}

export interface IdentityRepository {
  findUserByEmail(email: string): Promise<UserRow | undefined>;
  findUserById(id: number): Promise<UserRow | undefined>;
  insertUser(user: NewUser): Promise<UserRow>;
  insertSession(session: {
    id: string;
    userId: number;
    expiresAt: Date;
  }): Promise<void>;
  findSession(id: string): Promise<SessionRecord | undefined>;
  deleteSession(id: string): Promise<void>;
  loadAccess(userId: number): Promise<AccessInfo>;
}

export const createIdentityRepository = (
  db: Kysely<Database>,
): IdentityRepository => ({
  findUserByEmail: (email) =>
    db
      .selectFrom("users")
      .selectAll()
      .where("email", "=", email)
      .executeTakeFirst(),

  findUserById: (id) =>
    db.selectFrom("users").selectAll().where("id", "=", id).executeTakeFirst(),

  insertUser: (user) =>
    db
      .insertInto("users")
      .values({
        name: user.name,
        email: user.email,
        password_hash: user.passwordHash,
        role: user.role,
      })
      .returningAll()
      .executeTakeFirstOrThrow(),

  insertSession: async (session) => {
    await db
      .insertInto("sessions")
      .values({
        id: session.id,
        user_id: session.userId,
        expires_at: session.expiresAt,
      })
      .execute();
  },

  findSession: async (id) => {
    const row = await db
      .selectFrom("sessions")
      .select(["user_id", "expires_at"])
      .where("id", "=", id)
      .executeTakeFirst();
    return row ? { userId: row.user_id, expiresAt: row.expires_at } : undefined;
  },

  deleteSession: async (id) => {
    await db.deleteFrom("sessions").where("id", "=", id).execute();
  },

  // نقش‌های فعال کاربر و اجتماع مجوزهای آن‌ها؛ نقش غیرفعال هیچ مجوزی نمی‌دهد
  loadAccess: async (userId) => {
    const rows = await db
      .selectFrom("user_roles as ur")
      .innerJoin("roles as r", "r.id", "ur.role_id")
      .leftJoin("role_permissions as rp", "rp.role_id", "r.id")
      .select(["r.key as role_key", "rp.permission_key as permission_key"])
      .where("ur.user_id", "=", userId)
      .where("r.is_active", "=", true)
      .execute();

    const roles = new Set<string>();
    const permissions = new Set<string>();
    for (const row of rows) {
      roles.add(row.role_key);
      if (row.permission_key) permissions.add(row.permission_key);
    }
    return { roles: [...roles].sort(), permissions: [...permissions].sort() };
  },
});
