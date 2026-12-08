import { randomBytes } from 'node:crypto'
import { sql } from 'kysely'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from './connection.js'
import { createMigrator } from './migrator.js'
import type { MigrationRecord } from './migrator.js'

const url = process.env.TEST_DATABASE_URL

if (!url) {
  console.warn('TEST_DATABASE_URL is not set: the PostgreSQL migration tests are skipped.')
}

describe.skipIf(!url)('migrator on PostgreSQL', () => {
  const schema = `tmp_f011_${randomBytes(4).toString('hex')}`
  let db: ReturnType<typeof createDb>

  const migrations: MigrationRecord = {
    '20260101_001_create_items': {
      async up(trx) {
        await trx.schema
          .withSchema(schema)
          .createTable('items')
          .addColumn('id', 'integer', (column) => column.primaryKey())
          .execute()
      },
      async down(trx) {
        await trx.schema.withSchema(schema).dropTable('items').execute()
      },
    },
  }

  beforeAll(async () => {
    db = createDb(url!)
    await sql`create schema ${sql.id(schema)}`.execute(db)
  })

  afterAll(async () => {
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(db)
    await db.destroy()
  })

  const itemsTableExists = async (): Promise<boolean> => {
    const result = await sql<{ present: boolean }>`
      select to_regclass(${`${schema}.items`}) is not null as present
    `.execute(db)
    return result.rows[0].present
  }

  it('applies a pending migration once and does nothing on the second run', async () => {
    const migrator = createMigrator(db, migrations, { schema })

    const first = await migrator.migrateToLatest()
    expect(first.error).toBeUndefined()
    expect(first.results).toHaveLength(1)
    expect(await itemsTableExists()).toBe(true)

    const second = await migrator.migrateToLatest()
    expect(second.error).toBeUndefined()
    expect(second.results ?? []).toHaveLength(0)
  })

  it('rolls back the latest migration', async () => {
    const result = await createMigrator(db, migrations, { schema }).migrateDown()
    expect(result.error).toBeUndefined()
    expect(await itemsTableExists()).toBe(false)
  })
})
