import { sql } from "kysely";
import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("categories")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().generatedAlwaysAsIdentity(),
    )
    .addColumn("slug", "text", (column) => column.notNull().unique())
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("parent_id", "integer", (column) =>
      column.references("categories.id"),
    )
    .execute();

  await sql`
    insert into categories (slug, name) values
      ('electronics', 'الکترونیک'),
      ('collectibles', 'کلکسیون و عتیقه'),
      ('decor', 'خانه و دکور'),
      ('art', 'هنر'),
      ('cars', 'خودرو و موتور')
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("categories").execute();
}
