import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "kysely";
import { describe, expect, it } from "vitest";
import { createDb } from "./db/connection.js";
import { migrations } from "./db/migrations/index.js";
import { createMigrator } from "./db/migrator.js";
import { PERMISSIONS, ROLE_DEFAULTS } from "./modules/rbac/catalog.js";

const root = path.resolve(process.cwd(), "..");

const read = (file: string): string =>
  readFileSync(path.join(root, file), "utf8");

describe("documents match the implementation", () => {
  const matrix = read("docs/role-permission-matrix.md");

  it("lists every permission and every system role in the role-permission matrix", () => {
    for (const permission of PERMISSIONS) {
      expect(matrix, permission.key).toContain(`\`${permission.key}\``);
    }

    for (const key of Object.keys(ROLE_DEFAULTS)) {
      expect(matrix, key).toContain(`\`${key}\``);
    }
  });

  it("marks in the matrix exactly the permissions each system role has", () => {
    const lines = matrix.split("\n");
    const keys = Object.keys(ROLE_DEFAULTS);

    const header = lines.find((line) => line.startsWith("| مجوز"));

    expect(header).toBeDefined();

    const columns = header!
      .split("|")
      .slice(2, -2)
      .map((cell) => cell.trim());

    expect(columns).toHaveLength(keys.length);

    for (const permission of PERMISSIONS) {
      const row = lines.find((line) =>
        line.startsWith(`| \`${permission.key}\``),
      );

      expect(row, permission.key).toBeDefined();

      const cells = row!
        .split("|")
        .slice(2, -2)
        .map((cell) => cell.trim());

      expect(cells).toHaveLength(columns.length);

      columns.forEach((column, index) => {
        const role = keys.find((key) => column.includes(`\`${key}\``));

        expect(role, `Unknown role column: ${column}`).toBeDefined();

        const expected = ROLE_DEFAULTS[role!].permissions.includes(
          permission.key,
        )
          ? "✓"
          : "–";

        expect(cells[index], `${permission.key} × ${role}`).toBe(expected);
      });
    }
  });

  it("mentions every dashboard route group in the dashboard specification", () => {
    const spec = read("docs/dashboard-specification.md");

    for (const route of [
      "/admin/roles",
      "/admin/users",
      "/admin/orders",
      "/me",
      "/seller",
      "/desk",
      "/admin/images",
    ]) {
      expect(spec, route).toContain(route);
    }
  });

  it.skipIf(!process.env.TEST_DATABASE_URL)(
    "documents every table of the database",
    async () => {
      const db = createDb(process.env.TEST_DATABASE_URL!);

      try {
        const { error } = await createMigrator(
          db,
          migrations,
        ).migrateToLatest();

        if (error) throw error;

        const tables = await sql<{ name: string }>`
          select table_name as name
          from information_schema.tables
          where table_schema = 'public'
            and table_type = 'BASE TABLE'
            and table_name not like 'kysely_%'
        `.execute(db);

        const design = read("DATABASE-DESIGN.md");

        for (const table of tables.rows) {
          expect(design, table.name).toContain(`\`${table.name}\``);
        }
      } finally {
        await db.destroy();
      }
    },
  );
});
