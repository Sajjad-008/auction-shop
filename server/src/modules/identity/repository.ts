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
});
