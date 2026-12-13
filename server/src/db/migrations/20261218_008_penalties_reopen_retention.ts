import { sql } from "kysely";
import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table auctions add column round integer not null default 1`.execute(
    db,
  );
  await sql`alter table auctions add column hidden_at timestamptz`.execute(db);

  // هر دور مزایده می‌تواند سفارش خودش را داشته باشد
  await sql`alter table settlements add column round integer not null default 1`.execute(
    db,
  );
  await sql`alter table settlements add column purged_at timestamptz`.execute(
    db,
  );
  await sql`alter table settlements drop constraint if exists settlements_auction_id_key`.execute(
    db,
  );
  await sql`create unique index settlements_auction_round_unique on settlements (auction_id, round)`.execute(
    db,
  );

  await db.schema
    .createTable("penalties")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("user_id", "integer", (column) =>
      column.notNull().references("users.id"),
    )
    .addColumn("settlement_id", "integer", (column) =>
      column.notNull().unique().references("settlements.id"),
    )
    .addColumn("auction_id", "integer", (column) =>
      column.notNull().references("auctions.id"),
    )
    .addColumn("amount", "bigint", (column) =>
      column.notNull().check(sql`amount > 0`),
    )
    .addColumn("rate_percent", "integer", (column) => column.notNull())
    .addColumn("status", "text", (column) =>
      column
        .notNull()
        .defaultTo("unpaid")
        .check(sql`status in ('unpaid', 'paid', 'waived')`),
    )
    .addColumn("created_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .addColumn("paid_at", "timestamptz")
    .addColumn("waived_by", "integer", (column) =>
      column.references("users.id"),
    )
    .addColumn("waived_at", "timestamptz")
    .addColumn("waive_reason", "text")
    .execute();
  await db.schema
    .createIndex("penalties_user_idx")
    .on("penalties")
    .column("user_id")
    .execute();

  // پرداخت می‌تواند برای یک سفارش یا برای یک جریمه باشد
  await sql`alter table payments alter column settlement_id drop not null`.execute(
    db,
  );
  await sql`alter table payments add column penalty_id integer references penalties(id)`.execute(
    db,
  );
  await sql`alter table payments add constraint payments_one_target check (num_nonnulls(settlement_id, penalty_id) = 1)`.execute(
    db,
  );
  await sql`create unique index payments_one_success_per_penalty on payments (penalty_id) where status = 'succeeded'`.execute(
    db,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from payments where penalty_id is not null`.execute(db);
  await sql`drop index if exists payments_one_success_per_penalty`.execute(db);
  await sql`alter table payments drop constraint if exists payments_one_target`.execute(
    db,
  );
  await sql`alter table payments drop column penalty_id`.execute(db);
  await sql`alter table payments alter column settlement_id set not null`.execute(
    db,
  );
  await db.schema.dropTable("penalties").execute();
  await sql`drop index if exists settlements_auction_round_unique`.execute(db);
  await sql`alter table settlements drop column purged_at`.execute(db);
  await sql`alter table settlements drop column round`.execute(db);
  await sql`alter table auctions drop column hidden_at`.execute(db);
  await sql`alter table auctions drop column round`.execute(db);
}
