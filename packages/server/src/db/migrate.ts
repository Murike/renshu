import { resolve } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { databasePath, openDatabase, type Db } from "./client";
import { ensureTimestampTriggers } from "./triggers";

const MIGRATIONS_FOLDER = resolve(import.meta.dirname, "../../drizzle");

/** Applies pending migrations, then (re-)installs the timestamp triggers. */
export const applyMigrations = (db: Db): void => {
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  ensureTimestampTriggers(db);
};

if (import.meta.filename === process.argv[1]) {
  const path = databasePath();
  applyMigrations(openDatabase(path));
  console.log(`migrated ${path}`);
}
