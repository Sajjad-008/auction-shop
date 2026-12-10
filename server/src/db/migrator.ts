import type { Kysely } from 'kysely'
import { Migrator } from 'kysely/migration'

type MigratorOptions = ConstructorParameters<typeof Migrator>[0]

export type MigrationRecord = Awaited<
  ReturnType<MigratorOptions['provider']['getMigrations']>
>

export interface MigratorSettings {
  schema?: string
}

// مهاجرت‌ها در کد ثبت می‌شوند (نه با خواندن پوشه)، تا روی هر میزبانی کار کند
export const createMigrator = (
  db: Kysely<any>,
  migrations: MigrationRecord,
  settings: MigratorSettings = {},
): Migrator =>
  new Migrator({
    db,
    provider: { getMigrations: async () => migrations },
    ...(settings.schema ? { migrationTableSchema: settings.schema } : {}),
  })
