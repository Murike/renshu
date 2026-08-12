import { existsSync } from "node:fs";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import type { Db } from "./client";
import { entries, reviews } from "./schema";

export type ContentInspection = {
  registeredEntries: number;
  reviews: number;
};

export const inspectContent = (db: Db): ContentInspection => ({
  registeredEntries: db
    .select({ id: entries.id })
    .from(entries)
    .where(eq(entries.kind, "custom"))
    .all().length,
  reviews: db.select({ id: reviews.id }).from(reviews).all().length,
});

/**
 * The seeded kana deck is reproducible from the table, so wiping it costs nothing. Registered entries
 * and review history are the user's own and cannot be regenerated — that is what makes a destructive
 * command worth refusing.
 */
export const holdsIrreplaceableContent = (inspection: ContentInspection): boolean =>
  inspection.registeredEntries > 0 || inspection.reviews > 0;

export const describeContent = (inspection: ContentInspection): string =>
  [
    `${inspection.registeredEntries} registered ${inspection.registeredEntries === 1 ? "entry" : "entries"}`,
    `${inspection.reviews} ${inspection.reviews === 1 ? "review" : "reviews"}`,
  ].join(" and ");

/**
 * Whether this process could take the database for itself — in practice, whether the dev server is
 * still attached.
 *
 * The check is `locking_mode = EXCLUSIVE` followed by a write, because in WAL mode the obvious
 * candidates do not work: `BEGIN EXCLUSIVE` succeeds with a server attached (readers do not block
 * writers) and so does `wal_checkpoint(TRUNCATE)`. Both were measured before settling on this one.
 *
 * When something else is attached this fails without acquiring anything, so it cannot disturb a
 * running server.
 */
export const hasExclusiveAccess = (path: string): boolean => {
  if (!existsSync(path)) return true;

  // A short busy timeout so a held lock reports back immediately instead of blocking on the default
  // five seconds. Erring short is safe: it can only make the answer *more* cautious, and answering
  // "free" when something is attached is the failure that loses data.
  const probe = new Database(path, { timeout: 250 });
  try {
    probe.pragma("locking_mode = EXCLUSIVE");
    probe.exec("BEGIN IMMEDIATE");
    probe.exec("ROLLBACK");
    return true;
  } catch {
    return false;
  } finally {
    probe.close();
  }
};

const REQUIRED_TABLES = ["users", "entries", "cards", "reviews", "card_stats"] as const;

/** Why `path` is not a usable renshu database, or null when it is one. */
export const databaseProblem = (path: string): string | null => {
  if (!existsSync(path)) return "there is no file at that path";

  const candidate = new Database(path, { readonly: true });
  try {
    const present = new Set(
      candidate
        .prepare("select name from sqlite_master where type = 'table'")
        .all()
        .map((row) => (row as { name: string }).name),
    );

    const missing = REQUIRED_TABLES.filter((table) => !present.has(table));
    if (missing.length > 0) return `it is missing the ${missing.join(", ")} table(s)`;

    const integrity = candidate.pragma("integrity_check") as { integrity_check: string }[];
    if (integrity[0]?.integrity_check !== "ok") return "SQLite reports it as corrupt";

    return null;
  } catch (error) {
    return `SQLite could not read it (${error instanceof Error ? error.message : String(error)})`;
  } finally {
    candidate.close();
  }
};
