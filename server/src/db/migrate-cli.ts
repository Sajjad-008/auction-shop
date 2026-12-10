import dotenv from "dotenv";
import { ConfigError, loadDatabaseConfig } from "../config.js";
import { createDb } from "./connection.js";
import { migrations } from "./migrations/index.js";
import { createMigrator } from "./migrator.js";

dotenv.config({ quiet: true });

const run = async (): Promise<number> => {
  const direction = process.argv[2] === "down" ? "down" : "up";

  let databaseUrl: string;
  try {
    databaseUrl = loadDatabaseConfig().DATABASE_URL;
  } catch (error) {
    console.error(
      error instanceof ConfigError ? error.message : "Configuration error",
    );
    return 1;
  }

  const db = createDb(databaseUrl);
  try {
    const migrator = createMigrator(db, migrations);
    const { error, results } =
      direction === "down"
        ? await migrator.migrateDown()
        : await migrator.migrateToLatest();

    for (const result of results ?? []) {
      console.log(
        `${result.status}: ${result.direction} ${result.migrationName}`,
      );
    }

    if (error) {
      console.error(
        "Migration failed:",
        error instanceof Error ? error.message : error,
      );
      return 1;
    }

    if (!results?.length) console.log("Nothing to migrate.");
    return 0;
  } finally {
    await db.destroy();
  }
};

process.exitCode = await run();
