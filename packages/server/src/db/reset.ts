import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { databasePath, openDatabase, type Db } from "./client";
import { exportDatabase, exportRoot } from "./export";
import { applyMigrations } from "./migrate";
import { entries, reviews } from "./schema";
import { seed } from "./seed";

export type ResetInspection = {
  registeredEntries: number;
  reviews: number;
};

export const inspectForReset = (db: Db): ResetInspection => ({
  registeredEntries: db
    .select({ id: entries.id })
    .from(entries)
    .where(eq(entries.kind, "custom"))
    .all().length,
  reviews: db.select({ id: reviews.id }).from(reviews).all().length,
});

/**
 * The seeded kana deck is reproducible from the table, so wiping it costs nothing. Registered
 * entries and review history are the user's own and cannot be regenerated — that is what makes a
 * reset worth refusing.
 */
export const holdsIrreplaceableContent = (inspection: ResetInspection): boolean =>
  inspection.registeredEntries > 0 || inspection.reviews > 0;

const describe = (inspection: ResetInspection): string =>
  [
    `${inspection.registeredEntries} registered ${inspection.registeredEntries === 1 ? "entry" : "entries"}`,
    `${inspection.reviews} ${inspection.reviews === 1 ? "review" : "reviews"}`,
  ].join(" and ");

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
    const inspection = inspectForReset(existing);

    if (holdsIrreplaceableContent(inspection)) {
      if (!force) {
        console.error(
          `Refusing to reset ${path}: it holds ${describe(inspection)}.\n\n` +
            `That content is yours and cannot be regenerated — the kana deck can.\n` +
            `  · Keep it:      npm run db:export\n` +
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
      console.log(`backed up ${describe(inspection)} to ${backup}`);
    }

    existing.$client.close();
  }

  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${path}${suffix}`, { force: true });

  const db = openDatabase(path);
  applyMigrations(db);
  const report = seed(db);

  console.log(`reset ${path}: ${report.entriesCreated} entries, ${report.cardsCreated} cards`);
}
