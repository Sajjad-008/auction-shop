import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";

export interface Database {}

export const createDb = (databaseUrl: string): Kysely<Database> =>
  new Kysely<Database>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({ connectionString: databaseUrl, max: 5 }),
    }),
  });

export const pingDb = async (db: Kysely<Database>): Promise<boolean> => {
  await sql`select 1`.execute(db);
  return true;
};
