import { sql } from "kysely";
import type { Kysely } from "kysely";

interface Seed {
  slug: string;
  name: string;
  parent: string | null;
}

// والد همیشه پیش از فرزند می‌آید
const tree: Seed[] = [
  { slug: "sports", name: "ورزش و سرگرمی", parent: null },
  { slug: "books", name: "کتاب و نشریات", parent: null },

  { slug: "mobile", name: "موبایل و تبلت", parent: "electronics" },
  { slug: "phones", name: "گوشی موبایل", parent: "mobile" },
  { slug: "tablets", name: "تبلت", parent: "mobile" },
  { slug: "wearables", name: "ساعت و مچ‌بند هوشمند", parent: "mobile" },
  { slug: "computers", name: "لپ‌تاپ و کامپیوتر", parent: "electronics" },
  { slug: "laptops", name: "لپ‌تاپ", parent: "computers" },
  { slug: "pc-parts", name: "قطعات کامپیوتر", parent: "computers" },
  { slug: "audio-video", name: "صوتی و تصویری", parent: "electronics" },
  { slug: "headphones", name: "هدفون و هدست", parent: "audio-video" },
  { slug: "speakers", name: "اسپیکر", parent: "audio-video" },
  { slug: "tv", name: "تلویزیون و نمایشگر", parent: "audio-video" },
  { slug: "cameras", name: "دوربین", parent: "electronics" },

  { slug: "watches", name: "ساعت مچی و جیبی", parent: "collectibles" },
  { slug: "coins-notes", name: "سکه و اسکناس", parent: "collectibles" },
  { slug: "stamps", name: "تمبر", parent: "collectibles" },
  { slug: "antiques", name: "اشیای عتیقه", parent: "collectibles" },

  { slug: "rugs", name: "فرش و گلیم", parent: "decor" },
  { slug: "furniture", name: "مبلمان", parent: "decor" },
  { slug: "lighting", name: "روشنایی و لوستر", parent: "decor" },
  { slug: "tableware", name: "ظروف و سفره", parent: "decor" },

  { slug: "paintings", name: "نقاشی", parent: "art" },
  { slug: "art-photos", name: "عکاسی هنری", parent: "art" },
  { slug: "sculpture", name: "مجسمه", parent: "art" },
  { slug: "calligraphy", name: "خوشنویسی", parent: "art" },

  { slug: "car", name: "خودرو", parent: "cars" },
  { slug: "motorcycle", name: "موتورسیکلت", parent: "cars" },
  { slug: "car-parts", name: "لوازم یدکی", parent: "cars" },

  { slug: "fitness", name: "تجهیزات ورزشی", parent: "sports" },
  { slug: "toys-games", name: "بازی و اسباب‌بازی", parent: "sports" },
  { slug: "instruments", name: "ساز و موسیقی", parent: "sports" },

  { slug: "rare-books", name: "کتاب نایاب", parent: "books" },
  { slug: "magazines", name: "مجله و نشریه", parent: "books" },
];

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table categories add column position integer not null default 0`.execute(
    db,
  );
  await sql`alter table categories add column is_active boolean not null default true`.execute(
    db,
  );
  await sql`alter table categories add column path text not null default ''`.execute(
    db,
  );
  await sql`alter table categories add column depth integer not null default 1`.execute(
    db,
  );

  // پنج دسته‌ی موجود، ریشه‌اند
  await sql`update categories set path = '/' || id || '/', position = id where parent_id is null`.execute(
    db,
  );

  let position = 100;
  for (const item of tree) {
    const parentResult = item.parent
      ? await sql<{ id: number; path: string; depth: number }>`
          select id, path, depth from categories where slug = ${item.parent}
        `.execute(db)
      : undefined;
    const parent = parentResult?.rows[0];

    const inserted = await sql<{ id: number }>`
      insert into categories (slug, name, parent_id, position, depth, path)
      values (${item.slug}, ${item.name}, ${parent?.id ?? null}, ${position}, ${(parent?.depth ?? 0) + 1}, '')
      returning id
    `.execute(db);

    const id = inserted.rows[0].id;
    await sql`update categories set path = ${`${parent?.path ?? "/"}${id}/`} where id = ${id}`.execute(
      db,
    );
    position += 1;
  }

  await sql`alter table categories add constraint categories_depth_check check (depth between 1 and 4)`.execute(
    db,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from categories where parent_id is not null or slug in ('sports', 'books')`.execute(
    db,
  );
  await sql`alter table categories drop constraint categories_depth_check`.execute(
    db,
  );
  await sql`alter table categories drop column depth`.execute(db);
  await sql`alter table categories drop column path`.execute(db);
  await sql`alter table categories drop column is_active`.execute(db);
  await sql`alter table categories drop column position`.execute(db);
}
