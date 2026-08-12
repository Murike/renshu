import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { databasePath, openDatabase, workspaceRoot, type Db } from "./client";
import { ALL_TABLES, TABLES_WITH_UPDATED_AT } from "./schema";

/**
 * The portability contract (ADR 0005) is kept by this script, not by a paragraph promising it. It
 * writes one JSONL file per table plus a schema derived from the live Drizzle metadata — derived,
 * so it cannot drift from what is actually stored.
 */

/**
 * Where exports go. One place, so a scratch run pointed at `EXPORT_DIR` cannot write into the real
 * repository — including the backup `db:reset` takes before wiping.
 */
export const exportRoot = (): string => {
  const configured = process.env["EXPORT_DIR"];
  return configured === undefined ? join(workspaceRoot(), "export") : resolve(configured);
};

/** SQLite's two storage types, and what to call them in a dialect-neutral schema. */
const PORTABLE_TYPES: Record<string, string> = { text: "TEXT", integer: "INTEGER" };

const portableType = (sqliteType: string): string =>
  PORTABLE_TYPES[sqliteType.toLowerCase()] ?? sqliteType.toUpperCase();

type ColumnManifest = {
  name: string;
  sqliteType: string;
  portableType: string;
  notNull: boolean;
  primaryKey: boolean;
};

type TableManifest = {
  table: string;
  rowCount: number;
  columns: readonly ColumnManifest[];
  foreignKeys: readonly string[];
  checks: readonly string[];
};

const describeTable = (table: (typeof ALL_TABLES)[number], rowCount: number): TableManifest => {
  const config = getTableConfig(table);

  return {
    table: config.name,
    rowCount,
    columns: config.columns.map((column) => ({
      name: column.name,
      sqliteType: column.getSQLType(),
      portableType: portableType(column.getSQLType()),
      notNull: column.notNull,
      primaryKey: column.primary,
    })),
    foreignKeys: config.foreignKeys.map((foreignKey) => {
      const reference = foreignKey.reference();
      const columns = reference.columns.map((column) => column.name).join(", ");
      const foreign = reference.foreignColumns.map((column) => column.name).join(", ");
      return `(${columns}) -> ${getTableConfig(reference.foreignTable).name}(${foreign})`;
    }),
    checks: config.checks.map((check) => check.name),
  };
};

const createTableSql = (manifest: TableManifest): string => {
  const columns = manifest.columns.map(
    (column) => `  ${column.name} ${column.portableType}${column.notNull ? " NOT NULL" : ""}`,
  );

  const primaryKey = manifest.columns.filter((column) => column.primaryKey).map((c) => c.name);
  if (primaryKey.length > 0) columns.push(`  PRIMARY KEY (${primaryKey.join(", ")})`);

  const notes = manifest.foreignKeys.map((fk) => `-- foreign key: ${fk}`);
  if (manifest.checks.length > 0) notes.push(`-- checks: ${manifest.checks.join(", ")}`);

  return [...notes, `CREATE TABLE ${manifest.table} (`, columns.join(",\n"), ");"].join("\n");
};

const README = (manifests: readonly TableManifest[]): string =>
  `# Renshu data export

One JSONL file per table — one JSON object per line, no wrapping array, so a large table streams.
\`schema.sql\` and \`manifest.json\` are generated from the live schema, not hand-maintained.

## Reading this into another database

SQLite has only two relevant storage types, so every column needs one of these mappings:

| Here | Postgres | MySQL | Note |
|---|---|---|---|
| \`TEXT\` timestamps (\`created_at\`, \`updated_at\`, \`reviewed_at\`, \`last_seen_at\`, \`retired_at\`) | \`timestamptz\` | \`DATETIME(3)\` | ISO-8601 UTC with milliseconds |
| \`TEXT\` ids | \`uuid\` or \`text\` | \`CHAR(36)\` | UUIDv7, so time-ordered |
| \`TEXT\` JSON (\`entries.segments\`, \`entries.tags\`) | \`jsonb\` | \`JSON\` | Shape owned by Zod in \`@renshu/shared\` |
| \`INTEGER\` | \`integer\` | \`INT\` | No booleans are currently stored; any that appear are 0/1 |

Two behaviours are implemented in the database and must be recreated by hand:

- **Timestamp defaults** — every timestamp column defaults to \`strftime('%Y-%m-%dT%H:%M:%fZ','now')\`.
  In Postgres that is \`DEFAULT now()\`; in MySQL \`DEFAULT CURRENT_TIMESTAMP(3)\`.
- **\`updated_at\` triggers** on ${TABLES_WITH_UPDATED_AT.join(" and ")} (ADR 0007). Postgres needs an
  equivalent trigger; MySQL can use \`ON UPDATE CURRENT_TIMESTAMP(3)\`.

\`reviews\` is the ledger and \`card_stats\` is only a cache of it — if the aggregates ever look
wrong after an import, recompute them from \`reviews\` rather than trusting them.

## Contents

${manifests.map((m) => `- \`${m.table}.jsonl\` — ${m.rowCount} row${m.rowCount === 1 ? "" : "s"}`).join("\n")}
`;

export const exportDatabase = (db: Db, directory: string): readonly TableManifest[] => {
  mkdirSync(directory, { recursive: true });

  const manifests = ALL_TABLES.map((table) => {
    const name = getTableConfig(table).name;

    // Raw select because this iterates tables generically; a typed select per table would mean
    // five copies of the same three lines and could still fall out of step with ALL_TABLES.
    const rows = db.all<Record<string, unknown>>(sql.raw(`SELECT * FROM "${name}"`));

    writeFileSync(
      join(directory, `${name}.jsonl`),
      rows.map((row) => JSON.stringify(row)).join("\n") + (rows.length > 0 ? "\n" : ""),
      "utf8",
    );

    return describeTable(table, rows.length);
  });

  writeFileSync(
    join(directory, "manifest.json"),
    JSON.stringify(manifests, null, 2) + "\n",
    "utf8",
  );
  writeFileSync(
    join(directory, "schema.sql"),
    [
      "-- Generated from the Drizzle schema. Dialect-neutral; see README.md for type mappings.",
      "",
      ...manifests.map(createTableSql),
    ].join("\n\n") + "\n",
    "utf8",
  );
  writeFileSync(join(directory, "README.md"), README(manifests), "utf8");

  return manifests;
};

if (import.meta.filename === process.argv[1]) {
  const directory = exportRoot();
  const manifests = exportDatabase(openDatabase(databasePath()), directory);

  for (const manifest of manifests) console.log(`${manifest.table}: ${manifest.rowCount} rows`);
  console.log(`exported to ${directory}`);
}
