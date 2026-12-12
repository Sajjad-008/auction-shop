import { sql } from "kysely";
import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("settlements")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("auction_id", "integer", (column) =>
      column.notNull().unique().references("auctions.id"),
    )
    .addColumn("seller_id", "integer", (column) =>
      column.notNull().references("users.id"),
    )
    .addColumn("winner_id", "integer", (column) =>
      column.notNull().references("users.id"),
    )
    .addColumn("amount", "bigint", (column) =>
      column.notNull().check(sql`amount > 0`),
    )
    .addColumn("status", "text", (column) =>
      column
        .notNull()
        .check(
          sql`status in ('awaiting_payment', 'paid', 'shipped', 'completed', 'defaulted')`,
        ),
    )
    .addColumn("due_at", "timestamptz", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .addColumn("recipient_name", "text")
    .addColumn("phone", "text")
    .addColumn("postal_code", "text")
    .addColumn("address", "text")
    .addColumn("paid_at", "timestamptz")
    .addColumn("shipped_at", "timestamptz")
    .addColumn("completed_at", "timestamptz")
    .execute();

  await db.schema
    .createIndex("settlements_winner_idx")
    .on("settlements")
    .column("winner_id")
    .execute();
  await db.schema
    .createIndex("settlements_seller_idx")
    .on("settlements")
    .column("seller_id")
    .execute();

  await db.schema
    .createTable("payments")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("settlement_id", "integer", (column) =>
      column.notNull().references("settlements.id"),
    )
    .addColumn("gateway", "text", (column) => column.notNull())
    .addColumn("gateway_reference", "text", (column) =>
      column.notNull().unique(),
    )
    .addColumn("gateway_outcome", "text", (column) =>
      column.check(sql`gateway_outcome in ('success', 'failure')`),
    )
    .addColumn("amount", "bigint", (column) =>
      column.notNull().check(sql`amount > 0`),
    )
    .addColumn("status", "text", (column) =>
      column
        .notNull()
        .defaultTo("pending")
        .check(sql`status in ('pending', 'succeeded', 'failed')`),
    )
    .addColumn("created_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .addColumn("updated_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await sql`
    create unique index payments_one_success_per_settlement
    on payments (settlement_id) where status = 'succeeded'
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("payments").execute();
  await db.schema.dropTable("settlements").execute();
}
