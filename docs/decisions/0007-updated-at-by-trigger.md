# 0007 — `updated_at` is maintained by a trigger, applied idempotently

- **Status:** Accepted
- **Date:** 2026-08-11

## Context

[ADR 0005](./0005-portability-contract.md) requires timestamps to be written **by the database, not
by application code**, so no row can carry a client's clock or timezone. `created_at` gets that for
free from a column default. `updated_at` does not: SQLite has no `ON UPDATE CURRENT_TIMESTAMP`, the
one thing MySQL gives away and Postgres does with a trigger.

The alternative is Drizzle's `$onUpdate`, which injects a value on every `.update()` call. It cannot
be forgotten by a repo function — Drizzle handles it centrally — but the value comes from the
application's clock, which is what ADR 0005 exists to prevent.

The complication is where to put the trigger. The obvious place is the generated migration, but
Drizzle Kit implements several SQLite `ALTER`s by recreating the table (create new, copy, drop old,
rename). **A table recreation drops the triggers attached to it**, so a trigger written into
migration `0000` would silently disappear during some unrelated migration years later, and
`updated_at` would quietly freeze.

## Decision

A trigger per table with an `updated_at` column, applied by `db:migrate` as
`CREATE TRIGGER IF NOT EXISTS` **after** the Drizzle migrations run — not written into a migration
file. See `packages/server/src/db/triggers.ts`.

Because it is idempotent and runs on every migrate, a table recreation that drops the trigger is
repaired the next time migrations are applied. The hazard heals itself instead of needing to be
remembered.

The trigger carries a `WHEN NEW.updated_at = OLD.updated_at` guard, which makes recursion impossible
regardless of the `recursive_triggers` pragma, and lets an explicitly-set `updated_at` stand.

A test asserts that `updated_at` actually changes on update without the caller setting it. That
turns the remaining failure mode from silent into a red test.

## Consequences

- `updated_at` is genuinely database-managed, so ADR 0005 holds for every timestamp.
- Triggers do not appear in the migration history, so a database built by replaying the SQL files
  alone would lack them. Our only supported path is `db:migrate`, and `db:export` documents the
  triggers for whoever imports the data elsewhere.
- Adding a table with `updated_at` means adding its name to `TABLES_WITH_UPDATED_AT`. Forgetting
  means no trigger, which the test catches only for tables it covers — so the test list and that
  constant should grow together.

## Alternatives

- **Trigger written into the generated migration** — conventional, and quietly broken the first time
  Drizzle recreates that table. Rejected for that reason alone.
- **Drizzle's `$onUpdate`** — robust and central, but application-clock timestamps, which
  contradicts ADR 0005. Reconsider only if triggers become a maintenance problem in practice.
- **No `updated_at`** — the entries list wants "recently edited", and reconstructing it from an audit
  trail we do not have would be worse.
