import dotenv from "dotenv";
import { loadDatabaseConfig } from "../config.js";
import { createDb } from "../db/connection.js";
import { hashPassword } from "../modules/identity/password.js";
import { createIdentityRepository } from "../modules/identity/repository.js";

dotenv.config({ quiet: true });

const run = async (): Promise<number> => {
  const [role, email, name] = process.argv.slice(2);
  const password = process.env.STAFF_PASSWORD ?? process.env.ADMIN_PASSWORD;

  if (
    (role !== "admin" && role !== "support") ||
    !email ||
    !name ||
    !password ||
    password.length < 8
  ) {
    console.error(
      'Usage: set STAFF_PASSWORD (at least 8 characters), then: npm run create-admin -- <email> "<name>"  or  npm run create-support -- <email> "<name>"',
    );
    return 1;
  }

  const db = createDb(loadDatabaseConfig(process.env).DATABASE_URL);
  try {
    const repo = createIdentityRepository(db);
    const normalized = email.trim().toLowerCase();

    if (await repo.findUserByEmail(normalized)) {
      console.error("A user with this e-mail already exists.");
      return 1;
    }

    await repo.insertUser({
      name: name.trim(),
      email: normalized,
      passwordHash: await hashPassword(password),
      role,
    });
    console.log(`Created ${role}: ${normalized}`);
    return 0;
  } finally {
    await db.destroy();
  }
};

process.exitCode = await run();
