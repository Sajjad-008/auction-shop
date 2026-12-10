import { sql } from "kysely";
import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("users")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("email", "text", (column) =>
      column.notNull().check(sql`email = lower(email)`),
    )
    .addColumn("password_hash", "text", (column) => column.notNull())
    .addColumn("role", "text", (column) =>
      column.notNull().check(sql`role in ('buyer', 'seller', 'admin')`),
    )
    .addColumn("status", "text", (column) =>
      column
        .notNull()
        .defaultTo("active")
        .check(sql`status in ('active', 'suspended')`),
    )
    .addColumn("created_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await db.schema
    .createIndex("users_email_unique")
    .on("users")
    .column("email")
    .unique()
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("users").execute();
}
