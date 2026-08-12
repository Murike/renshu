import { existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { databasePath, openDatabase } from "./client";
import { backupRoot, backupStamp, createBackup, listBackups } from "./backup";
import {
  databaseProblem,
  describeContent,
  hasExclusiveAccess,
  holdsIrreplaceableContent,
  inspectContent,
  type ContentInspection,
} from "./guards";
import { applyMigrations } from "./migrate";

/** Newest by name — the stamps sort chronologically, which is why they are ISO-8601. */
export const newestBackup = (directory: string): string | undefined => {
  const files = listBackups(directory).filter((file) => !file.startsWith("replaced-"));
  const newest = files[files.length - 1];
  return newest === undefined ? undefined : join(directory, newest);
};

export type RestoreReport = {
  source: string;
  replaced: ContentInspection | null;
  /** Where the database being overwritten was saved, or null when there was nothing to save. */
  safetyCopy: string | null;
  restored: ContentInspection;
};

/**
 * Replaces `target` with `source`, keeping a snapshot of whatever was there.
 *
 * The copy is another `VACUUM INTO` rather than a file copy, so a source with an uncheckpointed WAL
 * beside it — a hand-made `cp -a data/` backup, say — restores completely instead of silently losing
 * whatever was in it.
 */
export const performRestore = (options: {
  source: string;
  target: string;
  backupDirectory: string;
  now: Date;
}): RestoreReport => {
  let replaced: ContentInspection | null = null;
  let safetyCopy: string | null = null;

  if (existsSync(options.target)) {
    const current = openDatabase(options.target);
    replaced = inspectContent(current);

    // A restore is destructive too, so it leaves a way back — the same principle as `db:reset`.
    safetyCopy = createBackup(
      current,
      options.backupDirectory,
      `replaced-${backupStamp(options.now)}.db`,
    );
    current.$client.close();
  }

  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${options.target}${suffix}`, { force: true });

  const incoming = openDatabase(options.source);
  incoming.$client.prepare("VACUUM INTO ?").run(options.target);
  incoming.$client.close();

  const restoredDb = openDatabase(options.target);
  // Idempotent: a no-op for a current backup, and it reinstalls the timestamp triggers for an older
  // one written before they existed (ADR 0007).
  applyMigrations(restoredDb);
  const restored = inspectContent(restoredDb);
  restoredDb.$client.close();

  return { source: options.source, replaced, safetyCopy, restored };
};

if (import.meta.filename === process.argv[1]) {
  const directory = backupRoot();
  const configured = process.env["BACKUP_FILE"];
  const source = configured === undefined ? newestBackup(directory) : resolve(configured);

  if (source === undefined) {
    console.error(
      `Nothing to restore: no backups in ${directory}.\n  · Make one first: npm run db:backup`,
    );
    process.exit(1);
  }

  const problem = databaseProblem(source);
  if (problem !== null) {
    console.error(`Refusing to restore ${source}: ${problem}.`);
    process.exit(1);
  }

  const target = databasePath();

  if (!hasExclusiveAccess(target)) {
    console.error(
      `Refusing to restore: something still has ${target} open.\n\n` +
        `Stop the dev server first. Replacing the file under a running server leaves it serving the\n` +
        `deleted one, so the restore appears to do nothing and later writes go nowhere.`,
    );
    process.exit(1);
  }

  console.log(`restoring ${source}`);
  const report = performRestore({ source, target, backupDirectory: directory, now: new Date() });

  if (report.safetyCopy !== null && report.replaced !== null) {
    const note = holdsIrreplaceableContent(report.replaced) ? "" : " (it held nothing of your own)";
    console.log(`  the database it replaced → ${report.safetyCopy}${note}`);
    console.log(`  replaced: ${describeContent(report.replaced)}`);
  }
  console.log(`  restored: ${describeContent(report.restored)}`);
  console.log(`  start again with: npm run dev`);
}
