import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database } from "../../db/types.js";

export interface PermissionRecord {
  key: string;
  group_key: string;
  description: string;
}

export interface RoleRecord {
  id: number;
  key: string;
  name: string;
  description: string;
  is_system: boolean;
  is_active: boolean;
}

export interface RoleWithAccess extends RoleRecord {
  permissions: string[];
  user_count: number;
}

export interface UserRoleRecord {
  id: number;
  key: string;
  name: string;
  is_active: boolean;
}

export type RevokeResult = "ok" | "not_assigned" | "last_admin";

export interface RbacRepository {
  listPermissions(): Promise<PermissionRecord[]>;
  listRoles(): Promise<RoleWithAccess[]>;
  findRole(id: number): Promise<RoleRecord | undefined>;
  rolePermissions(id: number): Promise<string[]>;
  unknownPermissions(keys: string[]): Promise<string[]>;
  createRole(input: {
    key: string;
    name: string;
    description: string;
    permissions: string[];
  }): Promise<number>;
  updateRole(
    id: number,
    patch: { name?: string; description?: string; isActive?: boolean },
    permissions?: string[],
  ): Promise<void>;
  deleteRole(id: number): Promise<void>;
  countUsers(roleId: number): Promise<number>;
  findUser(id: number): Promise<{ id: number; status: string } | undefined>;
  userRoles(userId: number): Promise<UserRoleRecord[]>;
  assign(userId: number, roleId: number, assignedBy: number): Promise<boolean>;
  revoke(userId: number, roleId: number): Promise<RevokeResult>;
}

const roleColumns = [
  "id",
  "key",
  "name",
  "description",
  "is_system",
  "is_active",
] as const;

export const createRbacRepository = (db: Kysely<Database>): RbacRepository => ({
  listPermissions: () =>
    db
      .selectFrom("permissions")
      .select(["key", "group_key", "description"])
      .orderBy("group_key")
      .orderBy("key")
      .execute(),

  async listRoles() {
    const roles = await db
      .selectFrom("roles")
      .select([...roleColumns])
      .orderBy("id")
      .execute();
    const grants = await db
      .selectFrom("role_permissions")
      .select(["role_id", "permission_key"])
      .orderBy("permission_key")
      .execute();
    const counts = await db
      .selectFrom("user_roles")
      .select(["role_id", sql<number>`count(*)`.as("n")])
      .groupBy("role_id")
      .execute();

    return roles.map((role) => ({
      ...role,
      permissions: grants
        .filter((g) => g.role_id === role.id)
        .map((g) => g.permission_key),
      user_count: Number(counts.find((c) => c.role_id === role.id)?.n ?? 0),
    }));
  },

  findRole: (id) =>
    db
      .selectFrom("roles")
      .select([...roleColumns])
      .where("id", "=", id)
      .executeTakeFirst(),

  async rolePermissions(id) {
    const rows = await db
      .selectFrom("role_permissions")
      .select("permission_key")
      .where("role_id", "=", id)
      .orderBy("permission_key")
      .execute();
    return rows.map((row) => row.permission_key);
  },

  async unknownPermissions(keys) {
    if (keys.length === 0) return [];
    const found = await db
      .selectFrom("permissions")
      .select("key")
      .where("key", "in", keys)
      .execute();
    const known = new Set(found.map((row) => row.key));
    return keys.filter((key) => !known.has(key));
  },

  createRole: ({ key, name, description, permissions }) =>
    db.transaction().execute(async (trx) => {
      const row = await trx
        .insertInto("roles")
        .values({ key, name, description })
        .returning("id")
        .executeTakeFirstOrThrow();
      if (permissions.length > 0) {
        await trx
          .insertInto("role_permissions")
          .values(
            permissions.map((permission) => ({
              role_id: row.id,
              permission_key: permission,
            })),
          )
          .execute();
      }
      return row.id;
    }),

  updateRole: (id, patch, permissions) =>
    db.transaction().execute(async (trx) => {
      const changes = {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.description !== undefined
          ? { description: patch.description }
          : {}),
        ...(patch.isActive !== undefined ? { is_active: patch.isActive } : {}),
      };
      if (Object.keys(changes).length > 0) {
        await trx
          .updateTable("roles")
          .set(changes)
          .where("id", "=", id)
          .execute();
      }
      if (permissions) {
        await trx
          .deleteFrom("role_permissions")
          .where("role_id", "=", id)
          .execute();
        if (permissions.length > 0) {
          await trx
            .insertInto("role_permissions")
            .values(
              permissions.map((permission) => ({
                role_id: id,
                permission_key: permission,
              })),
            )
            .execute();
        }
      }
    }),

  async deleteRole(id) {
    await db.deleteFrom("roles").where("id", "=", id).execute();
  },

  async countUsers(roleId) {
    const row = await db
      .selectFrom("user_roles")
      .select(sql<number>`count(*)`.as("n"))
      .where("role_id", "=", roleId)
      .executeTakeFirstOrThrow();
    return Number(row.n);
  },

  findUser: (id) =>
    db
      .selectFrom("users")
      .select(["id", "status"])
      .where("id", "=", id)
      .executeTakeFirst(),

  userRoles: (userId) =>
    db
      .selectFrom("user_roles as ur")
      .innerJoin("roles as r", "r.id", "ur.role_id")
      .select(["r.id", "r.key", "r.name", "r.is_active"])
      .where("ur.user_id", "=", userId)
      .orderBy("r.id")
      .execute(),

  async assign(userId, roleId, assignedBy) {
    const row = await db
      .insertInto("user_roles")
      .values({ user_id: userId, role_id: roleId, assigned_by: assignedBy })
      .onConflict((conflict) =>
        conflict.columns(["user_id", "role_id"]).doNothing(),
      )
      .returning("user_id")
      .executeTakeFirst();
    return row !== undefined;
  },

  // لغو نقش در یک تراکنش با قفل نقش admin؛ دو لغوِ هم‌زمان نمی‌توانند هر دو آخرین مدیر را بردارند
  revoke: (userId, roleId) =>
    db.transaction().execute(async (trx): Promise<RevokeResult> => {
      await trx
        .selectFrom("roles")
        .select("id")
        .where("key", "=", "admin")
        .forUpdate()
        .execute();

      const role = await trx
        .selectFrom("roles")
        .select(["id", "key"])
        .where("id", "=", roleId)
        .executeTakeFirst();
      const assigned = await trx
        .selectFrom("user_roles")
        .select("user_id")
        .where("user_id", "=", userId)
        .where("role_id", "=", roleId)
        .executeTakeFirst();
      if (!role || !assigned) return "not_assigned";

      if (role.key === "admin") {
        const target = await trx
          .selectFrom("users")
          .select("status")
          .where("id", "=", userId)
          .executeTakeFirstOrThrow();
        if (target.status === "active") {
          const active = await trx
            .selectFrom("user_roles as ur")
            .innerJoin("roles as r", "r.id", "ur.role_id")
            .innerJoin("users as u", "u.id", "ur.user_id")
            .select(sql<number>`count(*)`.as("n"))
            .where("r.key", "=", "admin")
            .where("r.is_active", "=", true)
            .where("u.status", "=", "active")
            .executeTakeFirstOrThrow();
          if (Number(active.n) <= 1) return "last_admin";
        }
      }

      await trx
        .deleteFrom("user_roles")
        .where("user_id", "=", userId)
        .where("role_id", "=", roleId)
        .execute();
      return "ok";
    }),
});
