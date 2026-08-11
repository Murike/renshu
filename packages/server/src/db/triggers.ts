import { sql } from "drizzle-orm";
import type { Db } from "./client";
import { TABLES_WITH_UPDATED_AT } from "./schema";

/**
 * SQLite has no `ON UPDATE CURRENT_TIMESTAMP`, so `updated_at` is maintained by a trigger rather
 * than by application code (ADR 0007) — a repo function that forgot to set it would silently leave
 * a stale value.
 *
 * These are applied by `db:migrate` with `IF NOT EXISTS` instead of being written into a generated
 * migration, because a later drizzle migration that recreates a table drops the triggers attached
 * to it. Re-running this restores them, so the hazard heals itself.
 *
 * The `WHEN` guard makes recursion impossible and lets an explicitly-set `updated_at` stand.
 */
export const ensureTimestampTriggers = (db: Db): void => {
  for (const table of TABLES_WITH_UPDATED_AT) {
    db.run(
      sql.raw(`
        CREATE TRIGGER IF NOT EXISTS ${table}_updated_at
        AFTER UPDATE ON ${table} FOR EACH ROW
        WHEN NEW.updated_at = OLD.updated_at
        BEGIN
          UPDATE ${table}
             SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE rowid = NEW.rowid;
        END;
      `),
    );
  }
};
