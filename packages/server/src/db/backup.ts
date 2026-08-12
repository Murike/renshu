import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { eq } from "drizzle-orm";
import { databasePath, openDatabase, workspaceRoot, type Db } from "./client";
import { describeContent, inspectContent } from "./guards";
import { entries } from "./schema";

/** Where snapshots go. Gitignored, like `data/` — they hold the same personal content. */
export const backupRoot = (): string => {
  const configured = process.env["BACKUP_DIR"];
  return configured === undefined ? join(workspaceRoot(), "backups") : resolve(configured);
};

export const backupStamp = (now: Date): string => now.toISOString().replaceAll(/[:.]/g, "-");

/**
 * A complete snapshot in a single file, via `VACUUM INTO`.
 *
 * This is the whole reason the command exists: WAL mode means committed data can be sitting in
 * `renshu.db-wal`, so copying `renshu.db` alone silently loses it. `VACUUM INTO` reads the database
 * and its WAL together and writes one checkpointed file, atomically, **without needing the server
 * stopped**.
 */
export const createBackup = (db: Db, directory: string, name: string): string => {
  mkdirSync(directory, { recursive: true });

  const target = join(directory, name);
  if (existsSync(target)) throw new Error(`refusing to overwrite ${target}`);

  // Parameterised so a path containing a quote cannot break the statement.
  db.$client.prepare("VACUUM INTO ?").run(target);

  return target;
};

export const listBackups = (directory: string): string[] =>
  existsSync(directory)
    ? readdirSync(directory)
        .filter((file) => file.endsWith(".db"))
        .toSorted()
    : [];

const countKana = (db: Db): number =>
  db.select({ id: entries.id }).from(entries).where(eq(entries.kind, "kana")).all().length;

if (import.meta.filename === process.argv[1]) {
  const path = databasePath();

  if (!existsSync(path)) {
    console.error(
      `Nothing to back up: there is no database at ${path}.\n  · Create one: npm run db:reset`,
    );
    process.exit(1);
  }

  const db = openDatabase(path);
  const directory = backupRoot();
  const file = createBackup(db, directory, `renshu-${backupStamp(new Date())}.db`);
  const summary = `${describeContent(inspectContent(db))} · ${countKana(db)} kana`;
  db.$client.close();

  console.log(`backed up to ${file}`);
  console.log(`  ${summary}`);
  console.log(
    `  ${listBackups(directory).length} backup(s) in ${directory} (nothing is pruned automatically)`,
  );
  console.log(`  restore with: npm run db:restore`);
}
