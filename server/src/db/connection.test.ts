import { sql } from "kysely";
import { describe, expect, it } from "vitest";
import { createDb } from "./connection.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the connection tests are skipped.",
  );
}

describe.skipIf(!url)("createDb", () => {
  it("returns bigint values and counts as numbers, not strings", async () => {
    const db = createDb(url!);
    try {
      const result = await sql<{ big: unknown; total: unknown }>`
        select 9007199254740::bigint as big, count(*) as total from (select 1) as t
      `.execute(db);
      expect(result.rows[0].big).toBe(9007199254740);
      expect(result.rows[0].total).toBe(1);
    } finally {
      await db.destroy();
    }
  });

  it("fails loudly for a bigint beyond the safe integer range", async () => {
    const db = createDb(url!);
    try {
      await expect(
        sql`select 9007199254740993::bigint as n`.execute(db),
      ).rejects.toThrow();
    } finally {
      await db.destroy();
    }
  });
});
