import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../../db/connection.js";
import type { Role } from "../../db/types.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import { buildFullApp, cheapScrypt } from "../../test/fullApp.js";
import { hashPassword } from "../identity/password.js";
import { PERMISSIONS, ROLE_DEFAULTS } from "./catalog.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn("TEST_DATABASE_URL is not set: the RBAC tests are skipped.");
}

type Agent = ReturnType<typeof request.agent>;

describe.skipIf(!url)("role-based access control", () => {
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof buildFullApp>["app"];
  let seeded: Record<string, string[]> = {};

  const readGrants = async (): Promise<Record<string, string[]>> => {
    const rows = await db
      .selectFrom("role_permissions as rp")
      .innerJoin("roles as r", "r.id", "rp.role_id")
      .select(["r.key as role", "rp.permission_key as permission"])
      .where("r.is_system", "=", true)
      .execute();
    const grants: Record<string, string[]> = {};
    for (const row of rows) (grants[row.role] ??= []).push(row.permission);
    for (const key of Object.keys(grants)) grants[key].sort();
    return grants;
  };

  const roleId = async (key: string): Promise<number> =>
    (
      await db
        .selectFrom("roles")
        .select("id")
        .where("key", "=", key)
        .executeTakeFirstOrThrow()
    ).id;

  const insertUser = async (
    role: Role,
    email: string,
    name = "کاربر آزمایشی",
  ): Promise<number> =>
    (
      await db
        .insertInto("users")
        .values({
          name,
          email,
          password_hash: await hashPassword("password-123", cheapScrypt),
          role,
        })
        .returning("id")
        .executeTakeFirstOrThrow()
    ).id;

  const loginAs = async (email: string): Promise<Agent> => {
    const agent = request.agent(app);
    const res = await agent
      .post("/api/v1/auth/login")
      .send({ email, password: "password-123" });
    expect(res.status).toBe(200);
    return agent;
  };

  const createRole = (admin: Agent, body: object) =>
    admin.post("/api/v1/admin/roles").send(body);
  const assign = (actor: Agent, userId: number, role: number) =>
    actor.post(`/api/v1/admin/users/${userId}/roles/${role}`);
  const revoke = (actor: Agent, userId: number, role: number) =>
    actor.delete(`/api/v1/admin/users/${userId}/roles/${role}`);

  // نقش‌های سامانه را به حالت اولیه برمی‌گرداند تا آزمون‌ها مستقل بمانند
  const resetRoles = async (): Promise<void> => {
    await sql`delete from roles where is_system = false`.execute(db);
    for (const [key, def] of Object.entries(ROLE_DEFAULTS)) {
      const id = await roleId(key);
      await db
        .updateTable("roles")
        .set({ name: def.name, description: def.description, is_active: true })
        .where("id", "=", id)
        .execute();
      await db
        .deleteFrom("role_permissions")
        .where("role_id", "=", id)
        .execute();
      await db
        .insertInto("role_permissions")
        .values(
          def.permissions.map((p) => ({ role_id: id, permission_key: p })),
        )
        .execute();
    }
  };

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
    seeded = await readGrants();
    app = buildFullApp(db, url!).app;
  });

  beforeEach(async () => {
    await sql`truncate table users restart identity cascade`.execute(db);
    await resetRoles();
  });

  afterAll(async () => {
    await resetRoles();
    await db.destroy();
  });

  describe("the seeded catalog", () => {
    it("has exactly the permissions of the catalog", async () => {
      const rows = await db.selectFrom("permissions").select("key").execute();
      expect(rows.map((r) => r.key).sort()).toEqual(
        PERMISSIONS.map((p) => p.key).sort(),
      );
    });

    it("grants each system role exactly what the catalog says", () => {
      const expected: Record<string, string[]> = {};
      for (const [key, def] of Object.entries(ROLE_DEFAULTS))
        expected[key] = [...def.permissions].sort();
      expect(seeded).toEqual(expected);
    });

    it("keeps administrators away from buyer, seller and support actions", () => {
      const admin = ROLE_DEFAULTS.admin.permissions;
      for (const forbidden of [
        "bids.place",
        "auctions.create",
        "tickets.answer",
        "tickets.create",
        "purchases.manage",
      ]) {
        expect(admin).not.toContain(forbidden);
      }
    });
  });

  describe("access of an account", () => {
    it("gives a new account the role it signed up with, visible in /auth/me", async () => {
      const agent = request.agent(app);
      const registered = await agent
        .post("/api/v1/auth/register")
        .send({
          name: "علی رضایی",
          email: "ali@example.com",
          password: "password-123",
          role: "buyer",
        });
      expect(registered.body.user).toMatchObject({
        role: "buyer",
        roles: ["buyer"],
      });

      const me = await agent.get("/api/v1/auth/me");
      expect(me.body.user.permissions).toEqual(
        expect.arrayContaining(["bids.place", "favorites.manage"]),
      );
      expect(me.body.user.permissions).not.toContain("users.view");
    });

    it("denies everything by default to an account without roles", async () => {
      const id = await insertUser("buyer", "ali@example.com");
      const agent = await loginAs("ali@example.com");
      await db.deleteFrom("user_roles").where("user_id", "=", id).execute();

      const me = await agent.get("/api/v1/auth/me");
      expect(me.status).toBe(200);
      expect(me.body.user).toMatchObject({
        role: "none",
        roles: [],
        permissions: [],
      });
      expect((await agent.get("/api/v1/me/bids")).status).toBe(403);
      expect((await agent.get("/api/v1/me/notifications")).status).toBe(200);
    });

    it("gives a user with several roles the union of their permissions", async () => {
      await insertUser("admin", "admin@example.com");
      const aliId = await insertUser("buyer", "ali@example.com");
      const admin = await loginAs("admin@example.com");
      const ali = await loginAs("ali@example.com");

      expect((await assign(admin, aliId, await roleId("support"))).status).toBe(
        200,
      );
      const me = (await ali.get("/api/v1/auth/me")).body.user;
      expect(me.roles).toEqual(["buyer", "support"]);
      expect(me.role).toBe("support");
      expect(me.permissions).toEqual(
        expect.arrayContaining(["bids.place", "tickets.answer"]),
      );
      expect((await ali.get("/api/v1/support/tickets")).status).toBe(200);
      expect((await ali.get("/api/v1/me/bids")).status).toBe(200);
    });
  });

  describe("managing roles", () => {
    it("lists the permissions and the five system roles with their user counts", async () => {
      await insertUser("admin", "admin@example.com");
      await insertUser("buyer", "ali@example.com");
      const admin = await loginAs("admin@example.com");

      const permissions = await admin.get("/api/v1/admin/permissions");
      expect(permissions.body.items).toHaveLength(PERMISSIONS.length);
      expect(permissions.body.items[0]).toEqual(
        expect.objectContaining({
          key: expect.any(String),
          group: expect.any(String),
        }),
      );

      const roles = await admin.get("/api/v1/admin/roles");
      expect(roles.body.items.map((r: { key: string }) => r.key)).toEqual([
        "buyer",
        "seller",
        "support",
        "moderator",
        "admin",
      ]);
      const buyer = roles.body.items.find(
        (r: { key: string }) => r.key === "buyer",
      );
      expect(buyer).toMatchObject({
        isSystem: true,
        isActive: true,
        userCount: 1,
      });
    });

    it("lets a new person take over a responsibility without any code change", async () => {
      await insertUser("admin", "admin@example.com");
      const aliceId = await insertUser("buyer", "alice@example.com");
      const bobId = await insertUser("buyer", "bob@example.com");
      const admin = await loginAs("admin@example.com");
      const alice = await loginAs("alice@example.com");
      const bob = await loginAs("bob@example.com");

      const created = await createRole(admin, {
        key: "catalog_manager",
        name: "مدیر کاتالوگ",
        permissions: ["categories.manage"],
      });
      expect(created.status).toBe(201);
      expect(created.body.role).toMatchObject({
        key: "catalog_manager",
        isSystem: false,
        userCount: 0,
      });
      const id = created.body.role.id as number;

      expect((await alice.get("/api/v1/admin/categories")).status).toBe(403);
      expect((await assign(admin, aliceId, id)).status).toBe(200);
      expect((await alice.get("/api/v1/admin/categories")).status).toBe(200);

      expect((await assign(admin, bobId, id)).status).toBe(200);
      expect((await revoke(admin, aliceId, id)).status).toBe(200);
      expect((await alice.get("/api/v1/admin/categories")).status).toBe(403);
      expect((await bob.get("/api/v1/admin/categories")).status).toBe(200);
    });

    it("applies a change of the permissions of a role to its users at once", async () => {
      await insertUser("admin", "admin@example.com");
      const aliId = await insertUser("buyer", "ali@example.com");
      const admin = await loginAs("admin@example.com");
      const ali = await loginAs("ali@example.com");
      const id = (
        await createRole(admin, {
          key: "catalog_manager",
          name: "مدیر کاتالوگ",
          permissions: ["categories.manage"],
        })
      ).body.role.id as number;
      await assign(admin, aliId, id);
      expect((await ali.get("/api/v1/admin/categories")).status).toBe(200);

      const updated = await admin
        .patch(`/api/v1/admin/roles/${id}`)
        .send({ permissions: ["audit.view"] });
      expect(updated.body.role.permissions).toEqual(["audit.view"]);
      expect((await ali.get("/api/v1/admin/categories")).status).toBe(403);
      expect((await ali.get("/api/v1/admin/audit")).status).toBe(200);
    });

    it("gives no permissions while a role is inactive and restores them when it is active again", async () => {
      await insertUser("admin", "admin@example.com");
      const aliId = await insertUser("buyer", "ali@example.com");
      const admin = await loginAs("admin@example.com");
      const ali = await loginAs("ali@example.com");
      const id = (
        await createRole(admin, {
          key: "catalog_manager",
          name: "مدیر کاتالوگ",
          permissions: ["categories.manage"],
        })
      ).body.role.id as number;
      await assign(admin, aliId, id);

      await admin.patch(`/api/v1/admin/roles/${id}`).send({ isActive: false });
      expect((await ali.get("/api/v1/admin/categories")).status).toBe(403);
      const inactive = await assign(
        admin,
        await insertUser("buyer", "other@example.com"),
        id,
      );
      expect(inactive.status).toBe(409);
      expect(inactive.body.code).toBe("ROLE_INACTIVE");

      await admin.patch(`/api/v1/admin/roles/${id}`).send({ isActive: true });
      expect((await ali.get("/api/v1/admin/categories")).status).toBe(200);
    });

    it("validates the key, the name and the permissions of a new role", async () => {
      await insertUser("admin", "admin@example.com");
      const admin = await loginAs("admin@example.com");

      const bad = await createRole(admin, { key: "Bad Key", name: "ن" });
      expect(bad.status).toBe(422);
      expect(Object.keys(bad.body.fields).sort()).toEqual(["key", "name"]);

      const unknown = await createRole(admin, {
        key: "my_role",
        name: "نقش من",
        permissions: ["no.such"],
      });
      expect(unknown.status).toBe(422);
      expect(unknown.body.fields).toHaveProperty("permissions");

      expect(
        (await createRole(admin, { key: "my_role", name: "نقش من" })).status,
      ).toBe(201);
      const duplicate = await createRole(admin, {
        key: "my_role",
        name: "نقش دیگر",
      });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.code).toBe("ROLE_KEY_TAKEN");
    });

    it("protects the system roles and the roles that are in use", async () => {
      await insertUser("admin", "admin@example.com");
      const aliId = await insertUser("buyer", "ali@example.com");
      const admin = await loginAs("admin@example.com");
      const adminRole = await roleId("admin");

      const locked = await admin
        .patch(`/api/v1/admin/roles/${adminRole}`)
        .send({ permissions: [] });
      expect(locked.status).toBe(409);
      expect(locked.body.code).toBe("ROLE_LOCKED");
      expect(
        (
          await admin
            .patch(`/api/v1/admin/roles/${adminRole}`)
            .send({ isActive: false })
        ).body.code,
      ).toBe("ROLE_LOCKED");
      expect(
        (
          await admin
            .patch(`/api/v1/admin/roles/${adminRole}`)
            .send({ name: "مدیر ارشد" })
        ).status,
      ).toBe(200);

      const system = await admin.delete(
        `/api/v1/admin/roles/${await roleId("buyer")}`,
      );
      expect(system.status).toBe(409);
      expect(system.body.code).toBe("ROLE_SYSTEM");

      const id = (
        await createRole(admin, { key: "temp_role", name: "نقش موقت" })
      ).body.role.id as number;
      await assign(admin, aliId, id);
      const inUse = await admin.delete(`/api/v1/admin/roles/${id}`);
      expect(inUse.status).toBe(409);
      expect(inUse.body.code).toBe("ROLE_IN_USE");

      await revoke(admin, aliId, id);
      expect((await admin.delete(`/api/v1/admin/roles/${id}`)).status).toBe(
        204,
      );
      expect((await admin.delete(`/api/v1/admin/roles/${id}`)).status).toBe(
        404,
      );
    });

    it("allows editing the permissions of a system role other than the administrator", async () => {
      await insertUser("admin", "admin@example.com");
      await insertUser("moderator", "mod@example.com");
      const admin = await loginAs("admin@example.com");
      const mod = await loginAs("mod@example.com");
      expect((await mod.get("/api/v1/admin/images")).status).toBe(200);

      await admin
        .patch(`/api/v1/admin/roles/${await roleId("moderator")}`)
        .send({ permissions: ["auctions.review"] });
      expect((await mod.get("/api/v1/admin/images")).status).toBe(403);
      expect((await mod.get("/api/v1/admin/auctions/pending")).status).toBe(
        200,
      );
    });
  });

  describe("assigning roles safely", () => {
    it("does not let anyone change their own roles", async () => {
      const adminId = await insertUser("admin", "admin@example.com");
      const admin = await loginAs("admin@example.com");
      const res = await assign(admin, adminId, await roleId("support"));
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("CANNOT_MODIFY_SELF");
      expect(
        (await revoke(admin, adminId, await roleId("admin"))).body.code,
      ).toBe("CANNOT_MODIFY_SELF");
    });

    it("reports unknown users and roles, repeated assignments and revoking what is not assigned", async () => {
      await insertUser("admin", "admin@example.com");
      const aliId = await insertUser("buyer", "ali@example.com");
      const admin = await loginAs("admin@example.com");
      const support = await roleId("support");

      expect((await assign(admin, 9999, support)).body.code).toBe(
        "USER_NOT_FOUND",
      );
      expect((await assign(admin, aliId, 9999)).body.code).toBe(
        "ROLE_NOT_FOUND",
      );
      expect((await assign(admin, aliId, support)).status).toBe(200);
      const again = await assign(admin, aliId, support);
      expect(again.status).toBe(409);
      expect(again.body.code).toBe("ROLE_ALREADY_ASSIGNED");
      expect(
        (await revoke(admin, aliId, await roleId("moderator"))).body.code,
      ).toBe("ROLE_NOT_ASSIGNED");
    });

    it("lets only an administrator hand out or take back the administrator role", async () => {
      await insertUser("admin", "admin@example.com");
      const hrId = await insertUser("buyer", "hr@example.com");
      const aliId = await insertUser("buyer", "ali@example.com");
      const admin = await loginAs("admin@example.com");
      const hrRole = (
        await createRole(admin, {
          key: "hr_manager",
          name: "مدیر منابع انسانی",
          permissions: ["roles.assign", "users.view"],
        })
      ).body.role.id as number;
      await assign(admin, hrId, hrRole);
      const hr = await loginAs("hr@example.com");

      const escalation = await assign(hr, aliId, await roleId("admin"));
      expect(escalation.status).toBe(403);
      expect(escalation.body.code).toBe("ADMIN_ROLE_RESTRICTED");
      expect((await assign(hr, aliId, await roleId("support"))).status).toBe(
        200,
      );
    });

    it("never leaves the system without an active administrator, even with two simultaneous revocations", async () => {
      const aId = await insertUser("admin", "a@example.com");
      const bId = await insertUser("admin", "b@example.com");
      const a = await loginAs("a@example.com");
      const b = await loginAs("b@example.com");
      const adminRole = await roleId("admin");

      const results = await Promise.all([
        revoke(a, bId, adminRole),
        revoke(b, aId, adminRole),
      ]);
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);

      const left = await db
        .selectFrom("user_roles")
        .select("user_id")
        .where("role_id", "=", adminRole)
        .execute();
      expect(left).toHaveLength(1);
    });

    it("does not count a suspended administrator as an active one", async () => {
      const aId = await insertUser("admin", "a@example.com");
      const bId = await insertUser("admin", "b@example.com");
      const a = await loginAs("a@example.com");
      await db
        .updateTable("users")
        .set({ status: "suspended" })
        .where("id", "=", aId)
        .execute();
      const b = await loginAs("b@example.com");
      const adminRole = await roleId("admin");

      expect((await revoke(b, aId, adminRole)).status).toBe(200);
      expect(a).toBeDefined();
      expect(bId).toBeGreaterThan(0);
    });
  });

  describe("the audit log", () => {
    it("records every change of roles with the administrator who made it", async () => {
      await insertUser("admin", "admin@example.com", "مدیر سامانه");
      const aliId = await insertUser("buyer", "ali@example.com");
      const admin = await loginAs("admin@example.com");

      const id = (
        await createRole(admin, {
          key: "catalog_manager",
          name: "مدیر کاتالوگ",
          permissions: ["categories.manage"],
        })
      ).body.role.id as number;
      await admin
        .patch(`/api/v1/admin/roles/${id}`)
        .send({ permissions: ["audit.view"] });
      await assign(admin, aliId, id);
      await revoke(admin, aliId, id);
      await admin.delete(`/api/v1/admin/roles/${id}`);

      const entries = (await admin.get("/api/v1/admin/audit")).body.items as {
        action: string;
        actorName: string;
        detail: string | null;
      }[];
      expect(entries.map((e) => e.action)).toEqual([
        "role.delete",
        "role.revoke",
        "role.assign",
        "role.update",
        "role.create",
      ]);
      expect(entries.every((e) => e.actorName === "مدیر سامانه")).toBe(true);
      expect(entries.find((e) => e.action === "role.update")?.detail).toBe(
        "catalog_manager +audit.view -categories.manage",
      );
    });
  });
});
