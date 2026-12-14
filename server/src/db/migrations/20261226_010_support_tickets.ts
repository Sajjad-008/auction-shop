import { sql } from "kysely";
import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table users drop constraint if exists users_role_check`.execute(
    db,
  );
  await sql`alter table users add constraint users_role_check check (role in ('buyer', 'seller', 'admin', 'support'))`.execute(
    db,
  );

  await db.schema
    .createTable("tickets")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("user_id", "integer", (column) =>
      column.notNull().references("users.id"),
    )
    .addColumn("category", "text", (column) =>
      column
        .notNull()
        .check(sql`category in ('technical', 'auction', 'account', 'other')`),
    )
    .addColumn("title", "text", (column) => column.notNull())
    .addColumn("status", "text", (column) =>
      column
        .notNull()
        .defaultTo("open")
        .check(sql`status in ('open', 'answered', 'closed')`),
    )
    .addColumn("created_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .addColumn("updated_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .execute();
  await db.schema
    .createIndex("tickets_user_idx")
    .on("tickets")
    .column("user_id")
    .execute();
  await db.schema
    .createIndex("tickets_status_idx")
    .on("tickets")
    .columns(["status", "updated_at"])
    .execute();

  await db.schema
    .createTable("ticket_messages")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("ticket_id", "integer", (column) =>
      column.notNull().references("tickets.id").onDelete("cascade"),
    )
    .addColumn("author_id", "integer", (column) =>
      column.notNull().references("users.id"),
    )
    .addColumn("from_support", "boolean", (column) => column.notNull())
    .addColumn("body", "text", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .execute();
  await db.schema
    .createIndex("ticket_messages_ticket_idx")
    .on("ticket_messages")
    .columns(["ticket_id", "id"])
    .execute();

  await db.schema
    .createTable("ticket_images")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("message_id", "integer", (column) =>
      column.notNull().references("ticket_messages.id").onDelete("cascade"),
    )
    .addColumn("position", "integer", (column) => column.notNull())
    .addColumn("content_type", "text", (column) => column.notNull())
    .addColumn("data", "bytea", (column) => column.notNull())
    .addUniqueConstraint("ticket_images_message_position", [
      "message_id",
      "position",
    ])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("ticket_images").execute();
  await db.schema.dropTable("ticket_messages").execute();
  await db.schema.dropTable("tickets").execute();
  await sql`delete from sessions where user_id in (select id from users where role = 'support')`.execute(
    db,
  );
  await sql`delete from users where role = 'support'`.execute(db);
  await sql`alter table users drop constraint users_role_check`.execute(db);
  await sql`alter table users add constraint users_role_check check (role in ('buyer', 'seller', 'admin'))`.execute(
    db,
  );
}
