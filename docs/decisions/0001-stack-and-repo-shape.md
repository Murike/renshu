# 0001 — Stack and repo shape

- **Status:** Accepted
- **Date:** 2026-08-09

## Context

A personal Japanese practice platform, single user for now, with an explicit expectation that it
may later move to the web and gain OAuth. The requirements fixed three things up front: Vue on the
front end, TypeScript on the back, SQLite as the store. Everything else was open.

Two constraints shaped the rest. First, _"it should be easy to extract data from the internal
SQLite if necessary, including migrating it to another DB"_. Second, _"future versions will require
OAuth"_.

## Decision

A three-package npm-workspace monorepo — `@renshu/shared`, `@renshu/server`, `@renshu/web` — with:

- **Hono** for the server. Tiny, TypeScript-first, and runtime-portable: the same handlers run on
  Node today and on an edge runtime if this becomes a hosted app.
- **Drizzle ORM** over **better-sqlite3**. The schema is TypeScript, migrations are generated SQL
  files that a human reads before applying, and the dialect is swappable — which is the concrete
  mechanism behind the migration requirement rather than a hope.
- **Zod** at every parsed boundary, with types inferred from the schemas rather than declared twice.
- **Vue 3 + Vite** on the front end.

`shared` is pure — no Node built-ins, no DB, no HTTP — so the browser can derive a reading exactly
the way the server stores it.

## Consequences

- Kana logic is written once and tested in isolation; the register preview cannot drift from the
  stored value.
- `better-sqlite3` is a native module, so Node ≥ 22 is a hard requirement and CI (if added) must
  build it.
- Drizzle's schema-first approach means a schema change without a generated migration is an
  obvious omission rather than a silent one.

## Alternatives

- **Express** — most conventional, but more boilerplate, no typed client, and no path to an edge
  runtime.
- **Kysely** instead of Drizzle — closer to raw SQL and very portable, but migrations are
  hand-written and there is no single schema source of truth. Rejected because the portability
  requirement is better served by generated, reviewable SQL.
- **Single package instead of a monorepo** — simpler, but it would have put the kana engine on one
  side of the wire or duplicated it across both.
