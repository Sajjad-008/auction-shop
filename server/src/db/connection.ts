import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import type { Database } from "./types.js";

export type { Database };

const INT8_OID = 20;
let parsersInstalled = false;

const installTypeParsers = (): void => {
  if (parsersInstalled) return;
  pg.types.setTypeParser(INT8_OID, (value: string) => {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed)) {
      throw new Error("bigint value is outside the safe integer range");
    }
    return parsed;
  });
  parsersInstalled = true;
};

export const createDb = (databaseUrl: string): Kysely<Database> => {
  installTypeParsers();
  return new Kysely<Database>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({ connectionString: databaseUrl, max: 5 }),
    }),
  });
};

export const pingDb = async (db: Kysely<Database>): Promise<boolean> => {
  await sql`select 1`.execute(db);
  return true;
};
