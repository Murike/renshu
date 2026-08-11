# 0005 — SQLite is an implementation detail (the portability contract)

- **Status:** Accepted
- **Date:** 2026-08-09

## Context

From the requirements: _"It should be easy to extract data from the internal SQLite if necessary,
including migrating it to another DB, if we move this to web."_ Paired with the OAuth expectation,
this says the data will probably outlive the single-user local file.

Portability is easy to claim and easy to lose. It is lost one convenient column type at a time —
an `INTEGER PRIMARY KEY AUTOINCREMENT` here, a `datetime('now','localtime')` there — and it is
discovered years later, during the migration, when it is expensive.

## Decision

A contract, enforced by convention and by an actual export script:

| Rule                                                                  | Why                                                                                                                              |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Timestamps are ISO-8601 UTC **TEXT**, defaulted **by the database**   | Portable to `timestamptz` and to MySQL `DATETIME`; DB-side defaults mean no row can be written with a client's clock or timezone |
| IDs are TEXT **UUIDv7**                                               | Time-sortable like an autoincrement, but collision-free when merged into a multi-tenant database later                           |
| No `AUTOINCREMENT`, anywhere                                          | Integer keys from separate installations collide on merge                                                                        |
| Booleans are INTEGER `0`/`1`, documented                              | SQLite has no boolean; being explicit makes the cast obvious on the way out                                                      |
| JSON columns are TEXT with a Zod schema owning the shape              | Casts cleanly to `jsonb` / MySQL `JSON`; validation is not delegated to the database                                             |
| No SQLite-only SQL in application queries                             | Dialect-specific SQL is confined to migrations and timestamp defaults                                                            |
| `PRAGMA foreign_keys = ON`                                            | SQLite does not enforce FKs by default, so the relational shape would only break _after_ export                                  |
| `npm run db:export` writes JSONL per table + a dialect-neutral schema | The promise is kept by a script that runs, not a paragraph that reassures                                                        |

Every user-owned table also carries `user_id` from the first migration, so the single-user file is
already shaped like a multi-user database.

## Consequences

- Slightly more verbose than idiomatic SQLite; UUID keys cost more bytes than integers. At personal
  scale this is not measurable.
- The export script must be kept working as tables are added — it is part of the Definition of
  Done, not an afterthought.
- Timestamps written by the DB mean the app cannot fabricate a `created_at`, which is also a
  correctness win for the telemetry.

## Alternatives

- **Write it down and rely on discipline** — the normal approach, and the reason most SQLite apps
  are hard to migrate. Rejected.
- **Use an abstraction layer that targets several databases from day one** — solves a problem we
  do not have yet, at the cost of the ORM's ergonomics today.
