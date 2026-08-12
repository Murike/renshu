# Contributing

For AI agents, [`CLAUDE.md`](./CLAUDE.md) is the binding document and this file is background.
For humans, this is the practical one.

## Setup

```bash
npm install          # Node >= 22; better-sqlite3 compiles a native module
npm run db:reset     # migrate + seed the kana deck; refuses once you have content of your own
npm run db:backup    # snapshot your data before experimenting (db:restore puts it back)
npm run dev
```

## Workspaces

| Package          | Contains                                           | Rule                                                                            |
| ---------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- |
| `@renshu/shared` | Kana table, romaji engine, schemas, weighting      | Pure. No Node built-ins, no DB, no HTTP. Runs in the browser and on the server. |
| `@renshu/server` | Hono API, Drizzle schema, migrations, seed, export | Owns all persistence.                                                           |
| `@renshu/web`    | Vue 3 SPA                                          | Owns no business rules — derivations come from `shared`.                        |

If you're about to put a Japanese-language rule in the server or the web app, it belongs in
`shared` instead. That's the boundary that keeps the browser preview and the stored value in
agreement.

## Working on it

1. Non-trivial change → write the spec first (`specs/<feature>/spec.md`). It's cheap and it's the
   thing you'll actually disagree with yourself about later.
2. Change the code.
3. `npm run typecheck && npm run test`.
4. Update the docs that the [tracking map](./.claude/docs/tracking.md) says to update — always
   including `docs/status.md`.

### Schema changes

Edit `packages/server/src/db/schema.ts`, then:

```bash
npm run db:generate    # writes a new SQL migration
# read the generated SQL — it is the artifact you are actually shipping
npm run db:migrate
```

Never hand-edit an applied migration. Never ship a schema change without its migration.

## Conventions

### File naming and module cohesion

camelCase for TS files, PascalCase for Vue components, lowercase folders. Group related helpers by
domain in one module — `kana/romaji.ts` with four related functions, not four files with one
export each. Fragmentation makes an unfamiliar reader (human or agent) open six files to
understand one idea.

Split a module when it holds two genuinely different responsibilities, not when it gets long.

### Style

Oxlint + Oxfmt. `npm run lint:fix` for the whole repo, `npx oxfmt <paths>` when you only touched a
few files — the repo-wide formatter will otherwise bury your diff in unrelated churn.

Comments in English, explaining _why_. Japanese orthography rules deserve comments; obvious code
does not.

### Commits

Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). The body should
say why, not restate the diff. When an agent collaborated, add a `Co-Authored-By` trailer.
