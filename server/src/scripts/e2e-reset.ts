import dotenv from "dotenv";
import { sql } from "kysely";
import { createDb } from "../db/connection.js";
import { migrations } from "../db/migrations/index.js";
import { createMigrator } from "../db/migrator.js";
import { hashPassword } from "../modules/identity/password.js";
import { requireTestDatabase } from "./testDb.js";

dotenv.config({ quiet: true });

export const E2E_PASSWORD = "e2e-password-123";

const accounts = [
  { name: "مدیر آزمایشی", email: "admin@e2e.test", role: "admin" },
  {
    name: "مدیر محتوای آزمایشی",
    email: "moderator@e2e.test",
    role: "moderator",
  },
  { name: "پشتیبان آزمایشی", email: "support@e2e.test", role: "support" },
  { name: "فروشنده آزمایشی", email: "seller@e2e.test", role: "seller" },
  { name: "خریدار آزمایشی", email: "buyer@e2e.test", role: "buyer" },
  { name: "خریدار دوم آزمایشی", email: "buyer2@e2e.test", role: "buyer" },
] as const;

const url = requireTestDatabase(process.env.TEST_DATABASE_URL);
const db = createDb(url);

try {
  const { error } = await createMigrator(db, migrations).migrateToLatest();
  if (error) throw error;

  await sql`truncate table users restart identity cascade`.execute(db);
  await sql`delete from roles where is_system = false`.execute(db);
  await sql`delete from moderation_terms where created_by is not null`.execute(
    db,
  );
  await sql`delete from image_blocklist`.execute(db);

  const passwordHash = await hashPassword(E2E_PASSWORD);
  for (const account of accounts) {
    await db
      .insertInto("users")
      .values({ ...account, password_hash: passwordHash })
      .execute();
  }
  console.log(
    `E2E database "${new URL(url).pathname.slice(1)}" is ready with ${accounts.length} accounts.`,
  );
} finally {
  await db.destroy();
}
