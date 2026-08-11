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

**Adding a table means updating `db:export`.** The portability promise is kept by a script that
runs. That is part of the Definition of Done, not a follow-up.

## Queries

- Go through Drizzle. Raw SQL needs a comment saying why.
- Types come from `InferSelectModel` / `InferInsertModel` — never hand-write a row type.
- Anything that must not half-apply goes in a transaction. `better-sqlite3` is synchronous, so
  transactions are cheap and have no `await` hazards — use them freely. Recording a review
  (append `reviews` + upsert `card_stats`) is the canonical example.

## Local data

The database file lives under `data/` and is gitignored — it is the user's content, not the
project's. `npm run db:reset` is destructive and only ever touches that local file.

Seeding is idempotent: it must be safe to run twice without duplicating the kana deck.
