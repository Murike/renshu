import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { databasePath, openDatabase } from "./client";
import { exportDatabase, exportRoot } from "./export";
import { describeContent, holdsIrreplaceableContent, inspectContent } from "./guards";
import { applyMigrations } from "./migrate";
import { seed } from "./seed";

/**
 * Destructive, and what it destroys is the whole point of the application — so it refuses when the
 * database holds anything the user typed, and takes an export first even when forced.
 *
 * Verification and experiments must point `DATABASE_PATH` at a throwaway file instead of reaching
 * for `--force`. See the `database` skill.
 */
if (import.meta.filename === process.argv[1]) {
  const path = databasePath();
  const force = process.argv.includes("--force") || process.env["RENSHU_FORCE_RESET"] === "1";

  if (existsSync(path)) {
    const existing = openDatabase(path);
    const inspection = inspectContent(existing);

    if (holdsIrreplaceableContent(inspection)) {
      if (!force) {
        console.error(
          `Refusing to reset ${path}: it holds ${describeContent(inspection)}.\n\n` +
            `That content is yours and cannot be regenerated — the kana deck can.\n` +
            `  · Keep it:      npm run db:backup   (then npm run db:restore to put it back)\n` +
            `  · Experiment:   DATABASE_PATH=/tmp/scratch.db npm run db:reset\n` +
            `  · Really wipe:  RENSHU_FORCE_RESET=1 npm run db:reset  (exports a backup first)\n\n` +
            `The env var rather than a flag because npm swallows --force on its way through the\n` +
            `workspace script.`,
        );
        process.exit(1);
      }

      const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
      const backup = join(exportRoot(), `backup-${stamp}`);
      exportDatabase(existing, backup);
      console.log(`backed up ${describeContent(inspection)} to ${backup}`);
    }

    existing.$client.close();
  }

  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${path}${suffix}`, { force: true });

  const db = openDatabase(path);
  applyMigrations(db);
  const report = seed(db);

  console.log(`reset ${path}: ${report.entriesCreated} entries, ${report.cardsCreated} cards`);
}
