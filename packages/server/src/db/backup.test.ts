import { copyFileSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backupStamp, createBackup, listBackups } from "./backup";
import { openDatabase, type Db } from "./client";
import { databaseProblem, hasExclusiveAccess, inspectContent } from "./guards";
import { newId } from "./ids";
import { applyMigrations } from "./migrate";
import { performRestore } from "./restore";
import { recordReview } from "./reviews";
import { cards, entries } from "./schema";
import { seed } from "./seed";
import { ensureLocalUser, LOCAL_USER_ID } from "./users";

let directory: string;
let dbPath: string;
let backups: string;
let db: Db;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "renshu-backup-"));
  dbPath = join(directory, "renshu.db");
  backups = join(directory, "backups");
  db = openDatabase(dbPath);
  applyMigrations(db);
  ensureLocalUser(db);
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

const registerEntry = (text: string): string => {
  const id = newId();
  db.insert(entries)
    .values({
      id,
      userId: LOCAL_USER_ID,
      kind: "custom",
      sourceText: text,
      segments: JSON.stringify([{ text }]),
      reading: text,
      romaji: "x",
      focusStart: 0,
      focusEnd: 1,
      focusText: text,
      focusAnswer: "x",
      translation: "x",
      focusTranslation: "x",
    })
    .run();
  return id;
};

describe("createBackup", () => {
  it("captures everything, including what is still only in the WAL", () => {
    seed(db);
    registerEntry("暑い");

    // Deliberately not checkpointed: this is the case a plain file copy loses.
    expect(statSync(`${dbPath}-wal`).size).toBeGreaterThan(0);

    const file = createBackup(db, backups, "snapshot.db");
    const restored = openDatabase(file);

    expect(inspectContent(restored)).toEqual({ registeredEntries: 1, reviews: 0 });
    expect(restored.select().from(entries).all()).toHaveLength(205);
  });

  // Why `cp renshu.db backup.db` is wrong, pinned as a test rather than left as advice.
  it("captures what copying the database file alone would lose", () => {
    seed(db);
    registerEntry("寒い");

    const naive = join(directory, "naive.db");
    copyFileSync(dbPath, naive);
    const naiveCopy = new Database(naive, { readonly: true });
    const inNaiveCopy = naiveCopy
      .prepare("select count(*) as n from entries where kind = 'custom'")
      .get() as { n: number };
    naiveCopy.close();

    const complete = openDatabase(createBackup(db, backups, "complete.db"));

    expect(inNaiveCopy.n).toBe(0);
    expect(inspectContent(complete).registeredEntries).toBe(1);
  });

  it("carries the triggers and the migration state", () => {
    seed(db);
    const file = createBackup(db, backups, "snapshot.db");
    const restored = new Database(file, { readonly: true });

    const triggers = restored
      .prepare("select count(*) as n from sqlite_master where type = 'trigger'")
      .get() as { n: number };
    const migrations = restored.prepare("select count(*) as n from __drizzle_migrations").get() as {
      n: number;
    };
    restored.close();

    expect(triggers.n).toBe(2);
    expect(migrations.n).toBeGreaterThan(0);
  });

  it("works while another connection is attached, so the server need not stop", () => {
    seed(db);
    const reader = new Database(dbPath);
    reader.prepare("select count(*) from entries").get();

    expect(() => createBackup(db, backups, "live.db")).not.toThrow();
    reader.close();
  });

  it("refuses to overwrite an existing snapshot", () => {
    createBackup(db, backups, "snapshot.db");

    expect(() => createBackup(db, backups, "snapshot.db")).toThrow(/refusing to overwrite/);
  });
});

describe("backupStamp", () => {
  it("sorts chronologically, which is what 'newest' relies on", () => {
    const earlier = backupStamp(new Date("2026-08-12T09:00:00.000Z"));
    const later = backupStamp(new Date("2026-08-12T10:00:00.000Z"));

    expect([later, earlier].toSorted()).toEqual([earlier, later]);
    expect(earlier).not.toContain(":");
  });
});

describe("performRestore", () => {
  const takeSnapshot = (): string => {
    seed(db);
    registerEntry("一つ");
    registerEntry("二つ");
    const card = db.select().from(cards).all()[0];
    recordReview(db, card?.id ?? "", "partial");

    return createBackup(db, backups, "snapshot.db");
  };

  it("replaces the database with the snapshot's contents", () => {
    const snapshot = takeSnapshot();

    // Diverge: drop one entry and add a different one.
    db.delete(entries).where(eq(entries.sourceText, "一つ")).run();
    registerEntry("三つ");
    db.$client.close();

    const report = performRestore({
      source: snapshot,
      target: dbPath,
      backupDirectory: backups,
      now: new Date("2026-08-12T10:00:00.000Z"),
    });

    expect(report.replaced).toEqual({ registeredEntries: 2, reviews: 1 });
    expect(report.restored).toEqual({ registeredEntries: 2, reviews: 1 });

    const after = openDatabase(dbPath);
    const texts = after
      .select({ text: entries.sourceText })
      .from(entries)
      .where(eq(entries.kind, "custom"))
      .all()
      .map((row) => row.text)
      .toSorted();
    expect(texts).toEqual(["一つ", "二つ"]);
  });

  // A restore is destructive too, so it must leave a way back.
  it("snapshots the database it is about to overwrite", () => {
    const snapshot = takeSnapshot();
    registerEntry("三つ");
    db.$client.close();

    const report = performRestore({
      source: snapshot,
      target: dbPath,
      backupDirectory: backups,
      now: new Date("2026-08-12T10:00:00.000Z"),
    });

    expect(report.safetyCopy).toMatch(/replaced-2026-08-12T10-00-00-000Z\.db$/);
    const saved = openDatabase(report.safetyCopy ?? "");
    expect(inspectContent(saved).registeredEntries).toBe(3);
  });

  it("leaves no stale WAL sidecar from the replaced database", () => {
    const snapshot = takeSnapshot();
    db.$client.close();

    performRestore({
      source: snapshot,
      target: dbPath,
      backupDirectory: backups,
      now: new Date(),
    });

    const sidecars = readdirSync(directory).filter((file) => file.startsWith("renshu.db-"));
    expect(sidecars.filter((file) => file.endsWith("-wal"))).toEqual([]);
  });

  it("restores onto a path with no database at all", () => {
    const snapshot = takeSnapshot();
    db.$client.close();
    for (const suffix of ["", "-wal", "-shm"]) rmSync(`${dbPath}${suffix}`, { force: true });

    const report = performRestore({
      source: snapshot,
      target: dbPath,
      backupDirectory: backups,
      now: new Date(),
    });

    expect(report.replaced).toBeNull();
    expect(report.safetyCopy).toBeNull();
    expect(report.restored.registeredEntries).toBe(2);
  });

  it("restores a source whose data is still in its own WAL", () => {
    seed(db);
    registerEntry("四つ");

    // Simulate a hand-made copy: a database plus an uncheckpointed WAL beside it.
    const handmade = join(directory, "handmade.db");
    const source = openDatabase(handmade);
    applyMigrations(source);
    ensureLocalUser(source);
    source
      .insert(entries)
      .values({
        id: newId(),
        userId: LOCAL_USER_ID,
        kind: "custom",
        sourceText: "五つ",
        segments: JSON.stringify([{ text: "五つ" }]),
        reading: "五つ",
        romaji: "x",
        focusStart: 0,
        focusEnd: 1,
        focusText: "五つ",
        focusAnswer: "x",
        translation: "x",
        focusTranslation: "x",
      })
      .run();
    expect(statSync(`${handmade}-wal`).size).toBeGreaterThan(0);
    db.$client.close();

    const report = performRestore({
      source: handmade,
      target: dbPath,
      backupDirectory: backups,
      now: new Date(),
    });

    expect(report.restored.registeredEntries).toBe(1);
    const after = openDatabase(dbPath);
    expect(
      after
        .select({ text: entries.sourceText })
        .from(entries)
        .where(eq(entries.kind, "custom"))
        .all(),
    ).toEqual([{ text: "五つ" }]);
  });
});

describe("listBackups", () => {
  it("returns nothing for a directory that does not exist yet", () => {
    expect(listBackups(join(directory, "absent"))).toEqual([]);
  });

  it("lists only database files, sorted", () => {
    createBackup(db, backups, "renshu-2026-08-12T10-00-00-000Z.db");
    createBackup(db, backups, "renshu-2026-08-12T09-00-00-000Z.db");

    expect(listBackups(backups)).toEqual([
      "renshu-2026-08-12T09-00-00-000Z.db",
      "renshu-2026-08-12T10-00-00-000Z.db",
    ]);
  });
});

describe("hasExclusiveAccess", () => {
  /**
   * The measured behaviour this relies on: in WAL mode `BEGIN EXCLUSIVE` and
   * `wal_checkpoint(TRUNCATE)` both succeed with another connection attached, so only
   * `locking_mode = EXCLUSIVE` followed by a write detects it.
   */
  it("is false while another connection is attached", () => {
    seed(db);
    const other = new Database(dbPath);
    other.prepare("select count(*) from entries").get();

    expect(hasExclusiveAccess(dbPath)).toBe(false);

    other.close();
  });

  it("is true once nothing else holds it", () => {
    seed(db);
    db.$client.close();

    expect(hasExclusiveAccess(dbPath)).toBe(true);
  });

  it("is true for a path with no database, since there is nothing to conflict with", () => {
    expect(hasExclusiveAccess(join(directory, "absent.db"))).toBe(true);
  });
});

describe("databaseProblem", () => {
  it("accepts a real snapshot", () => {
    seed(db);
    const file = createBackup(db, backups, "snapshot.db");

    expect(databaseProblem(file)).toBeNull();
  });

  it("rejects a path with nothing at it", () => {
    expect(databaseProblem(join(directory, "absent.db"))).toMatch(/no file/);
  });

  it("rejects a database that is not a renshu one", () => {
    const stranger = join(directory, "stranger.db");
    const other = new Database(stranger);
    other.exec("create table something (id text)");
    other.close();

    expect(databaseProblem(stranger)).toMatch(/missing the/);
  });

  it("rejects a file that is not a database", () => {
    const junk = join(directory, "junk.db");
    writeFileSync(junk, "not a database at all", "utf8");

    expect(databaseProblem(junk)).toMatch(/could not read it|corrupt/);
  });
});
