import { sql } from "kysely";
import type { Kysely } from "kysely";

const seed: Record<string, string[]> = {
  weapons: [
    "اسلحه",
    "سلاح گرم",
    "تفنگ",
    "تپانچه",
    "کلت",
    "مسلسل",
    "کلاشینکف",
    "فشنگ",
    "مهمات",
    "نارنجک",
    "مواد منفجره",
    "gun",
    "pistol",
    "rifle",
    "firearm",
    "ammo",
    "ammunition",
    "grenade",
    "explosives",
  ],
  drugs: [
    "مواد مخدر",
    "هروئین",
    "کوکائین",
    "ماری جوانا",
    "حشیش",
    "heroin",
    "cocaine",
    "marijuana",
    "cannabis",
  ],
  adult: ["مستهجن", "پورن", "porn", "pornography"],
  illegal: [
    "اسکناس جعلی",
    "مدرک جعلی",
    "کارت ملی جعلی",
    "counterfeit",
    "fake id",
  ],
  weak: [
    "چاقو",
    "خنجر",
    "شمشیر",
    "کمان",
    "knife",
    "dagger",
    "sword",
    "تریاک",
    "وافور",
    "قرص",
    "دارو",
    "مشروب",
    "الکل",
    "سیگار",
  ],
};

export async function up(db: Kysely<unknown>): Promise<void> {
  // هر تصویر وضعیت بررسی خودش را دارد؛ تصویرهای موجود از پیش پذیرفته‌شده حساب می‌شوند
  await sql`alter table auction_images add column review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected'))`.execute(
    db,
  );
  await sql`alter table auction_images add column review_reason text`.execute(
    db,
  );
  await sql`alter table auction_images add column content_hash text`.execute(
    db,
  );
  await sql`alter table auction_images add column reviewed_by integer references users(id)`.execute(
    db,
  );
  await sql`alter table auction_images add column reviewed_at timestamptz`.execute(
    db,
  );
  await sql`update auction_images set review_status = 'approved', content_hash = encode(sha256(data), 'hex')`.execute(
    db,
  );
  await sql`alter table auction_images alter column content_hash set not null`.execute(
    db,
  );
  await sql`create index auction_images_review_idx on auction_images (review_status, id)`.execute(
    db,
  );
  await sql`create index auction_images_hash_idx on auction_images (content_hash)`.execute(
    db,
  );

  await sql`alter table auctions add column cover_position integer`.execute(db);
  await sql`alter table auctions add column edited_at timestamptz`.execute(db);
  await sql`alter table auctions add column ending_notified_round integer not null default 0`.execute(
    db,
  );
  await sql`update auctions a set cover_position = (select min(position) from auction_images i where i.auction_id = a.id)`.execute(
    db,
  );

  await db.schema
    .createTable("image_blocklist")
    .addColumn("content_hash", "text", (c) => c.primaryKey())
    .addColumn("reason", "text", (c) => c.notNull())
    .addColumn("created_by", "integer", (c) => c.references("users.id"))
    .addColumn("created_at", "timestamptz", (c) =>
      c.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await db.schema
    .createTable("moderation_terms")
    .addColumn("id", "integer", (c) =>
      c.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("kind", "text", (c) =>
      c
        .notNull()
        .check(sql`kind in ('weapons', 'drugs', 'adult', 'illegal', 'weak')`),
    )
    .addColumn("term", "text", (c) => c.notNull())
    .addColumn("normalized", "text", (c) => c.notNull().unique())
    .addColumn("created_by", "integer")
    .addColumn("created_at", "timestamptz", (c) =>
      c.notNull().defaultTo(sql`now()`),
    )
    .execute();

  for (const [kind, terms] of Object.entries(seed)) {
    for (const term of terms) {
      await sql`insert into moderation_terms (kind, term, normalized) values (${kind}, ${term}, ${term.toLowerCase()})`.execute(
        db,
      );
    }
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("moderation_terms").execute();
  await db.schema.dropTable("image_blocklist").execute();
  await sql`alter table auctions drop column ending_notified_round`.execute(db);
  await sql`alter table auctions drop column edited_at`.execute(db);
  await sql`alter table auctions drop column cover_position`.execute(db);
  await sql`alter table auction_images drop column reviewed_at`.execute(db);
  await sql`alter table auction_images drop column reviewed_by`.execute(db);
  await sql`alter table auction_images drop column content_hash`.execute(db);
  await sql`alter table auction_images drop column review_reason`.execute(db);
  await sql`alter table auction_images drop column review_status`.execute(db);
}
