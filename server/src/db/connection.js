import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
export const createDb = (databaseUrl) => new Kysely({
    dialect: new PostgresDialect({
        pool: new pg.Pool({ connectionString: databaseUrl, max: 5 }),
    }),
});
export const pingDb = async (db) => {
    await sql `select 1`.execute(db);
    return true;
};
//# sourceMappingURL=connection.js.map