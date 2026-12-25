import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { sql } from "kysely";
import { createDb } from "../db/connection.js";
import { migrations } from "../db/migrations/index.js";
import { createMigrator } from "../db/migrator.js";
import { requireTestDatabase } from "./testDb.js";

dotenv.config({ quiet: true });

const START = "<!-- schema:start -->";
const END = "<!-- schema:end -->";

interface Column {
  table_name: string;
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
}
interface Constraint {
  table_name: string;
  name: string;
  type: string;
  definition: string;
}
interface Index {
  tablename: string;
  indexname: string;
  indexdef: string;
}
interface Foreign {
  child: string;
  parent: string;
  column: string;
}

const cell = (value: string | null): string =>
  value ? `\`${value.replace(/\|/g, "\\|")}\`` : "—";
const typeNames: Record<string, string> = {
  c: "CHECK",
  f: "FOREIGN KEY",
  p: "PRIMARY KEY",
  u: "UNIQUE",
};

const db = createDb(requireTestDatabase(process.env.TEST_DATABASE_URL));
try {
  const { error } = await createMigrator(db, migrations).migrateToLatest();
  if (error) throw error;

  const columns = (
    await sql<Column>`
      select table_name, column_name, data_type, is_nullable, column_default
      from information_schema.columns
      where table_schema = 'public' and table_name not like 'kysely_%'
      order by table_name, ordinal_position`.execute(db)
  ).rows;

  const constraints = (
    await sql<Constraint>`
      select c.conrelid::regclass::text as table_name, c.conname as name, c.contype as type,
             pg_get_constraintdef(c.oid) as definition
      from pg_constraint c join pg_namespace n on n.oid = c.connamespace
      where n.nspname = 'public' and c.conrelid::regclass::text not like 'kysely_%'
      order by c.conrelid::regclass::text, c.contype, c.conname`.execute(db)
  ).rows;

  const indexes = (
    await sql<Index>`
      select tablename, indexname, indexdef from pg_indexes
      where schemaname = 'public' and tablename not like 'kysely_%' order by tablename, indexname`.execute(
      db,
    )
  ).rows;

  const foreign = (
    await sql<Foreign>`
      select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent, a.attname as column
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
      join pg_namespace n on n.oid = c.connamespace
      where c.contype = 'f' and n.nspname = 'public' order by 1, 2, 3`.execute(
      db,
    )
  ).rows;

  const tables = [...new Set(columns.map((c) => c.table_name))];
  const out: string[] = [];

  out.push(
    "### نمودار ERD (تولیدشده از کلیدهای خارجی)",
    "",
    "```mermaid",
    "erDiagram",
  );
  for (const f of foreign)
    out.push(`  ${f.parent} ||--o{ ${f.child} : "${f.column}"`);
  out.push("```", "");

  out.push("### جدول‌ها", "");
  for (const table of tables) {
    out.push(
      `#### \`${table}\``,
      "",
      "| ستون | نوع | NULL | پیش‌فرض |",
      "|---|---|---|---|",
    );
    for (const c of columns.filter((x) => x.table_name === table)) {
      out.push(
        `| \`${c.column_name}\` | ${c.data_type} | ${c.is_nullable === "YES" ? "بله" : "خیر"} | ${cell(c.column_default)} |`,
      );
    }
    const own = constraints.filter((x) => x.table_name === table);
    if (own.length > 0) {
      out.push("", "| محدودیت | نوع | تعریف |", "|---|---|---|");
      for (const c of own)
        out.push(
          `| \`${c.name}\` | ${typeNames[c.type] ?? c.type} | ${cell(c.definition)} |`,
        );
    }
    const idx = indexes.filter((x) => x.tablename === table);
    if (idx.length > 0) {
      out.push("", "| ایندکس | تعریف |", "|---|---|");
      for (const i of idx)
        out.push(`| \`${i.indexname}\` | ${cell(i.indexdef)} |`);
    }
    out.push("");
  }

  const file = path.resolve(process.cwd(), "..", "DATABASE-DESIGN.md");
  const text = readFileSync(file, "utf8");
  const from = text.indexOf(START);
  const to = text.indexOf(END);
  if (from === -1 || to === -1)
    throw new Error(
      `Markers ${START} and ${END} not found in DATABASE-DESIGN.md`,
    );
  writeFileSync(
    file,
    `${text.slice(0, from + START.length)}\n\n${out.join("\n")}\n${text.slice(to)}`,
  );
  console.log(`DATABASE-DESIGN.md updated: ${tables.length} tables.`);
} finally {
  await db.destroy();
}
