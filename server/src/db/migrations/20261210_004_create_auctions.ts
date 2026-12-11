import { sql } from "kysely";
import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("auctions")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("seller_id", "integer", (column) =>
      column.notNull().references("users.id"),
    )
    .addColumn("category_id", "integer", (column) =>
      column.notNull().references("categories.id"),
    )
    .addColumn("title", "text", (column) => column.notNull())
    .addColumn("description", "text", (column) => column.notNull())
    .addColumn("search_text", "text", (column) => column.notNull())
    .addColumn("start_price", "bigint", (column) =>
      column.notNull().check(sql`start_price > 0`),
    )
    .addColumn("bid_step", "bigint", (column) =>
      column.notNull().check(sql`bid_step > 0`),
    )
    .addColumn("duration_minutes", "integer", (column) =>
      column.notNull().check(sql`duration_minutes > 0`),
    )
    .addColumn("status", "text", (column) =>
      column
        .notNull()
        .check(sql`status in ('pending_review', 'rejected', 'running')`),
    )
    .addColumn("review_reason", "text")
    .addColumn("reviewed_by", "integer", (column) =>
      column.references("users.id"),
    )
    .addColumn("reviewed_at", "timestamptz")
    .addColumn("has_image", "boolean", (column) =>
      column.notNull().defaultTo(false),
    )
    .addColumn("highest_bid", "bigint")
    .addColumn("highest_bidder_id", "integer", (column) =>
      column.references("users.id"),
    )
    .addColumn("bid_count", "integer", (column) =>
      column.notNull().defaultTo(0),
    )
    .addColumn("created_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .addColumn("published_at", "timestamptz")
    .addColumn("end_at", "timestamptz")
    .addCheckConstraint(
      "auctions_running_has_end",
      sql`status <> 'running' or end_at is not null`,
    )
    .execute();

  await db.schema
    .createIndex("auctions_status_end_idx")
    .on("auctions")
    .columns(["status", "end_at"])
    .execute();
  await db.schema
    .createIndex("auctions_seller_idx")
    .on("auctions")
    .column("seller_id")
    .execute();
  await db.schema
    .createIndex("auctions_category_idx")
    .on("auctions")
    .column("category_id")
    .execute();

  await db.schema
    .createTable("auction_images")
    .addColumn("auction_id", "integer", (column) =>
      column.primaryKey().references("auctions.id").onDelete("cascade"),
    )
    .addColumn("content_type", "text", (column) => column.notNull())
    .addColumn("data", "bytea", (column) => column.notNull())
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("auction_images").execute();
  await db.schema.dropTable("auctions").execute();
}
