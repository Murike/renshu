import { rmSync } from "node:fs";
import { databasePath, openDatabase } from "./client";
import { applyMigrations } from "./migrate";
import { seed } from "./seed";

/**
 * Destructive, and only ever touches the local file — that file is the user's own content, so this
 * is deliberately a separate command from `db:migrate`.
 */
if (import.meta.filename === process.argv[1]) {
  const path = databasePath();

  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${path}${suffix}`, { force: true });

  const db = openDatabase(path);
  applyMigrations(db);
  const report = seed(db);

  console.log(`reset ${path}: ${report.entriesCreated} entries, ${report.cardsCreated} cards`);
}
