import type { MigrationRecord } from '../migrator.js'

// هر مهاجرت جدید اینجا با نامی مرتب‌شونده ثبت می‌شود: 'YYYYMMDD_NNN_name'
// اولین مهاجرت واقعی (جدول کاربران) با F-012 می‌آید
export const migrations: MigrationRecord = {}
