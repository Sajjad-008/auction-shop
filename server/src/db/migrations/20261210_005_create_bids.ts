import { sql } from "kysely";
import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("bids")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("auction_id", "integer", (column) =>
      column.notNull().references("auctions.id").onDelete("cascade"),
    )
    .addColumn("user_id", "integer", (column) =>
      column.notNull().references("users.id"),
    )
    .addColumn("amount", "bigint", (column) =>
      column.notNull().check(sql`amount > 0`),
    )
    .addColumn("status", "text", (column) =>
      column
        .notNull()
        .defaultTo("active")
        .check(sql`status in ('active', 'void')`),
    )
    .addColumn("created_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await sql`
    create unique index bids_auction_amount_active_unique
    on bids (auction_id, amount) where status = 'active'
  `.execute(db);
  await db.schema
    .createIndex("bids_auction_idx")
    .on("bids")
    .columns(["auction_id", "created_at"])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("bids").execute();
}
