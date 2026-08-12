---
name: database
description: Drizzle + SQLite conventions, the migration workflow, the portability contract, and the export path. Load when touching the schema, writing a migration, writing a query, or changing db:export.
---

# Database

Schema: `packages/server/src/db/schema.ts`. Migrations: `packages/server/drizzle/`.

## Migration workflow — non-negotiable

```bash
# 1. edit packages/server/src/db/schema.ts
npm run db:generate      # 2. writes a new SQL file under packages/server/drizzle/
#    3. READ THE GENERATED SQL. It is the artifact you are shipping.
npm run db:migrate       # 4. apply
```

- A schema change **ships with its migration**, in the same change. Never one without the other.
- **Never hand-edit an applied migration.** Write a new one.
- Read the SQL before applying. Drizzle's diff is good, not clairvoyant — a rename can come out as
  drop + add, which is data loss you only notice afterwards.
- **Nothing outside a migration file gets hand-added to it.** Behaviour Drizzle cannot express —
  currently the `updated_at` triggers — is applied idempotently by `db:migrate` afterwards
  (`triggers.ts`), because Drizzle implements some SQLite `ALTER`s by recreating the table, and a
  recreation drops that table's triggers. See ADR 0007.

## Constraints Drizzle will not write for you

`text("kind", { enum: [...] })` is **types-only** — it emits no constraint, so a hand-written INSERT
or a bad import could store anything. Every column backed by one of the domain's literal unions gets
an explicit `check()` built from the same `@renshu/shared` const array (see `oneOf` in
`schema.ts`), so the database constraint and the TypeScript union cannot drift. Nullable ones need
`IS NULL OR …`.

Invariants worth a `check()` rather than a comment: `entries.focus_end > focus_start`, and
`card_stats.seen_count` equalling the sum of its three grade counts.

## The portability contract

SQLite is the current store, not an assumption
([ADR 0005](../../../docs/decisions/0005-portability-contract.md)). Every column you add obeys:

| Rule                                                      | Not this                                                                            |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| TEXT ISO-8601 **UTC** timestamps, defaulted **by the DB** | `Date.now()` in application code, integer epochs, localtime                         |
| TEXT **UUIDv7** primary keys                              | `INTEGER PRIMARY KEY AUTOINCREMENT`                                                 |
| INTEGER `0`/`1` for booleans, documented                  | Relying on a boolean type SQLite doesn't have                                       |
| TEXT JSON with a Zod schema owning the shape              | Unvalidated blobs, or structure spread across ad-hoc columns                        |
| `user_id` on every user-owned table                       | "We'll add it when OAuth lands" — that's a migration you don't need to owe yourself |
| Portable SQL in application queries                       | SQLite-only functions outside migrations and column defaults                        |

Foreign keys are enforced (`PRAGMA foreign_keys = ON` on every connection — SQLite is off by
default, so an unenforced FK would only be discovered after export).

**Adding a table means adding it to `ALL_TABLES` in `schema.ts`** — the export iterates that, and
derives the schema and manifest it writes from live Drizzle metadata, so neither can drift from what
is stored. A test round-trips the export into a second database and compares row counts, which is
what turns the portability promise into something proven rather than asserted.

## Queries

- Go through Drizzle. Raw SQL needs a comment saying why.
- Types come from `InferSelectModel` / `InferInsertModel` — never hand-write a row type.
- Anything that must not half-apply goes in a transaction. `better-sqlite3` is synchronous, so
  transactions are cheap and have no `await` hazards — use them freely. Recording a review
  (append `reviews` + upsert `card_stats`) is the canonical example.

## Local data

The database file lives under `data/` and is gitignored — it is the user's content, not the
project's. Because it is gitignored, **there is no copy anywhere**: destroying it is final.

**Never point `db:reset` at the default database.** Verification, experiments and demos set
`DATABASE_PATH` to a throwaway file:

```bash
DATABASE_PATH=/tmp/scratch.db npm run db:reset      # correct
npm run db:reset                                     # only when the user asks for it
```

`db:reset` now refuses when the database holds registered entries or review history — the seeded kana
deck is reproducible from the table, a sentence the user typed is not. `RENSHU_FORCE_RESET=1`
overrides it and exports a backup first (an env var rather than a flag, because npm swallows
`--force` on its way through the workspace script). The guard exists because an agent destroyed real
content this way; treat it as a backstop, not as permission.

**Stop the dev server before resetting or restoring.** A running process keeps the deleted file open
and goes on serving it, so requests appear to succeed against a database that no longer exists —
which is how the data loss above stayed invisible, and how a verification run produced results from a
phantom file. `db:restore` refuses when it cannot get exclusive access, for exactly this reason.

## Backups

`db:backup` snapshots with `VACUUM INTO`, and that choice is load-bearing. WAL mode means committed
data can still be in `renshu.db-wal` — on a live database the WAL has been observed **larger than the
main file** — so `cp renshu.db backup.db` silently loses recent writes. `VACUUM INTO` reads database
and WAL together and writes one checkpointed file, atomically, without stopping the server. A test
pins the difference by comparing a byte copy against a snapshot.

`db:restore` is `VACUUM INTO` in the other direction rather than a file copy, which means a source
with its own uncheckpointed WAL (a hand-made `cp -a data/`) restores completely, and no mismatched
sidecars can be left behind. It snapshots what it replaces first, so a restore is reversible.

### Detecting "the server still has it open"

Measured, not assumed — in WAL mode the obvious candidates do **not** work:

| Attempt | With a server attached |
|---|---|
| `BEGIN EXCLUSIVE` | succeeds — readers don't block writers in WAL |
| `PRAGMA wal_checkpoint(TRUNCATE)` | succeeds |
| `PRAGMA locking_mode = EXCLUSIVE` then a write | **SQLITE_BUSY** ✓ |

Only the third detects it, after a read *or* a write. It is what `hasExclusiveAccess` uses, with a
short busy timeout so it answers immediately instead of blocking on the default five seconds — erring
short is safe, because it can only make the answer more cautious, and answering "free" while
something is attached is the failure that loses data.

Seeding is idempotent, and not by accident: it compares `(script, source_text)` against what is
already stored rather than relying on a partial unique index, which Postgres supports and MySQL does
not. Running it after the kana table grows adds only the new rows, and a second run adds nothing.

## `card_stats` is a cache, `reviews` is the truth

Every aggregate must be recomputable from `reviews` alone — `recomputeTally()` is the definition of
what the columns mean, and a test asserts the stored row always equals it. If you add a stat, add it
to the recompute path in the same change, or the next person cannot trust either one.
