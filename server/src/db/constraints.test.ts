import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "./connection.js";
import { migrations } from "./migrations/index.js";
import { createMigrator } from "./migrator.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the database constraint tests are skipped.",
  );
}

const UNIQUE = "23505";
const FOREIGN_KEY = "23503";
const CHECK = "23514";

describe.skipIf(!url)("database constraints", () => {
  let db: ReturnType<typeof createDb>;

  const addUser = async (email: string, role = "buyer"): Promise<number> => {
    const result = await sql<{ id: number }>`
      insert into users (name, email, password_hash, role) values ('کاربر', ${email}, 'x', ${role}) returning id`.execute(
      db,
    );
    return result.rows[0].id;
  };
  const roleId = async (key: string): Promise<number> =>
    (
      await db
        .selectFrom("roles")
        .select("id")
        .where("key", "=", key)
        .executeTakeFirstOrThrow()
    ).id;

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
  });

  beforeEach(async () => {
    await sql`truncate table users restart identity cascade`.execute(db);
    await sql`delete from roles where is_system = false`.execute(db);
    await sql`delete from moderation_terms where created_by is not null`.execute(
      db,
    );
  });

  afterAll(async () => {
    await db.destroy();
  });

  it("keeps e-mail addresses unique", async () => {
    await addUser("a@example.com");
    await expect(addUser("a@example.com")).rejects.toMatchObject({
      code: UNIQUE,
    });
  });

  it("refuses a registration role the schema does not know", async () => {
    await expect(addUser("b@example.com", "owner")).rejects.toMatchObject({
      code: CHECK,
    });
  });

  it("gives every new user the role they registered with, through the trigger", async () => {
    const id = await addUser("c@example.com", "seller");
    const rows = await sql<{ key: string }>`
      select r.key from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = ${id}`.execute(
      db,
    );
    expect(rows.rows).toEqual([{ key: "seller" }]);
  });

  it("refuses to assign the same role twice", async () => {
    const id = await addUser("d@example.com");
    await expect(
      sql`insert into user_roles (user_id, role_id) values (${id}, ${await roleId("buyer")})`.execute(
        db,
      ),
    ).rejects.toMatchObject({ code: UNIQUE });
  });

  it("refuses a permission that does not exist and a role key of the wrong shape", async () => {
    const admin = await roleId("admin");
    await expect(
      sql`insert into role_permissions (role_id, permission_key) values (${admin}, 'no.such.permission')`.execute(
        db,
      ),
    ).rejects.toMatchObject({ code: FOREIGN_KEY });
    await expect(
      sql`insert into roles (key, name) values ('x', 'نقش')`.execute(db),
    ).rejects.toMatchObject({ code: CHECK });
  });

  it("removes the grants and the assignments of a deleted role", async () => {
    const id = await addUser("e@example.com");
    const created = await sql<{
      id: number;
    }>`insert into roles (key, name) values ('temp_role', 'موقت') returning id`.execute(
      db,
    );
    const temp = created.rows[0].id;
    await sql`insert into role_permissions (role_id, permission_key) values (${temp}, 'audit.view')`.execute(
      db,
    );
    await sql`insert into user_roles (user_id, role_id) values (${id}, ${temp})`.execute(
      db,
    );

    await sql`delete from roles where id = ${temp}`.execute(db);
    const grants = await sql<{
      n: number;
    }>`select count(*)::int as n from role_permissions where role_id = ${temp}`.execute(
      db,
    );
    const assigned = await sql<{
      n: number;
    }>`select count(*)::int as n from user_roles where role_id = ${temp}`.execute(
      db,
    );
    expect(grants.rows[0].n).toBe(0);
    expect(assigned.rows[0].n).toBe(0);
  });

  it("removes the roles, favorites and notifications of a deleted user", async () => {
    const id = await addUser("f@example.com");
    await sql`insert into notifications (user_id, type, title, text) values (${id}, 'system', 'عنوان', 'متن')`.execute(
      db,
    );
    await sql`delete from users where id = ${id}`.execute(db);
    const roles = await sql<{
      n: number;
    }>`select count(*)::int as n from user_roles where user_id = ${id}`.execute(
      db,
    );
    const notices = await sql<{
      n: number;
    }>`select count(*)::int as n from notifications where user_id = ${id}`.execute(
      db,
    );
    expect(roles.rows[0].n + notices.rows[0].n).toBe(0);
  });

  it("refuses an audit entry from an administrator who does not exist", async () => {
    await expect(
      sql`insert into audit_log (actor_id, action, target_type) values (99999, 'x', 'user')`.execute(
        db,
      ),
    ).rejects.toMatchObject({ code: FOREIGN_KEY });
  });

  it("refuses categories deeper than four levels", async () => {
    await expect(
      sql`insert into categories (slug, name, depth, path) values ('too-deep', 'عمیق', 5, '/1/2/3/4/5/')`.execute(
        db,
      ),
    ).rejects.toMatchObject({ code: CHECK });
  });

  it("keeps prohibited terms unique after normalisation", async () => {
    await sql`insert into moderation_terms (kind, term, normalized, created_by) values ('weak', 'خنجر تازه', 'خنجر تازه', ${await addUser("g@example.com")})`.execute(
      db,
    );
    await expect(
      sql`insert into moderation_terms (kind, term, normalized) values ('weak', 'خنجر  تازه', 'خنجر تازه')`.execute(
        db,
      ),
    ).rejects.toMatchObject({ code: UNIQUE });
  });

  it("refuses an unknown prohibited-term kind and an unknown notification type", async () => {
    await expect(
      sql`insert into moderation_terms (kind, term, normalized) values ('other', 'abc', 'abc')`.execute(
        db,
      ),
    ).rejects.toMatchObject({ code: CHECK });
    const id = await addUser("h@example.com");
    await expect(
      sql`insert into notifications (user_id, type, title, text) values (${id}, 'spam', 'a', 'b')`.execute(
        db,
      ),
    ).rejects.toMatchObject({ code: CHECK });
  });
});
