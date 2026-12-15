import { sql } from "kysely";
import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table auction_images drop constraint auction_images_pkey`.execute(
    db,
  );
  await sql`alter table auction_images add column id integer generated always as identity primary key`.execute(
    db,
  );
  await sql`alter table auction_images add column position integer not null default 1`.execute(
    db,
  );
  await sql`alter table auction_images alter column position drop default`.execute(
    db,
  );
  await sql`
    alter table auction_images
    add constraint auction_images_position_unique unique (auction_id, position) deferrable initially deferred
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from auction_images where position > 1`.execute(db);
  await sql`alter table auction_images drop constraint auction_images_position_unique`.execute(
    db,
  );
  await sql`alter table auction_images drop column id`.execute(db);
  await sql`alter table auction_images drop column position`.execute(db);
  await sql`alter table auction_images add primary key (auction_id)`.execute(
    db,
  );
}
