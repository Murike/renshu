# CLAUDE.md — rules for any agent working in this repo

**Read [`.claude/docs/tracking.md`](./.claude/docs/tracking.md) first.** It says where every kind
of knowledge lives and when to update it. These standards only survive because that map is
followed on every interaction — including yours.

## What this is

**Renshu** (練習, "practice") is a personal Japanese-learning platform with two interfaces:

- **Register** — capture arbitrary Japanese content (a word, a sentence) with per-symbol furigana,
  a chosen _focus point_, and translations.
- **Exercise** — drill that content as self-graded cards, alongside a built-in deck of every kana
  and kana combination.

### The product invariant — do not violate it

**The platform never validates an answer.** It shows a prompt, the user answers in their head or
on paper, the user hits _reveal_, and the user self-grades **success / partial / fail**. There is
no string comparison, no fuzzy matching, no scoring engine. Every feature request that starts with
"and then it checks if they got it right" is out of scope by design.

The value is elsewhere: content stored _exactly the way the user wants it_, and telemetry that
resurfaces what was hard before.

## Session start protocol

1. Read [`.claude/docs/tracking.md`](./.claude/docs/tracking.md) (the map).
2. Read [`docs/status.md`](./docs/status.md) — what exists, what's next, what changed last.
3. Read the skills that match your task (`.claude/skills/`). They are short and they are binding.
4. Read the actual source files you're about to change. Do not infer from docs alone.
5. If requirements are ambiguous, ask before building. A wrong guess costs more than a question.

## Session end protocol — the Definition of Done

A task is not done until all of these are true:

- [ ] `npm run typecheck` passes
- [ ] `npm run test` passes
- [ ] New behaviour has a test that would fail without the change
- [ ] Docs updated per the tracking map (ARCHITECTURE for design, ADR for decisions, skill for patterns)
- [ ] **`docs/status.md` updated** — what changed, what's next
- [ ] New files are `git add`-ed (see below)

Never report a task complete without proving it works. Run it, show the output, demonstrate the
behaviour. "Should work" is not a result.

## Hard rules

- **Never commit unless explicitly asked.** Make the changes; leave committing to the human.
- **Always `git add` new files as soon as you create them.** Untracked files are invisible in most
  diff viewers, so unstaged new work looks like no work at all. Staging is not committing.
- **Never run `db:reset` against the default database.** Point `DATABASE_PATH` at a throwaway file
  for anything you are verifying or demonstrating. `data/renshu.db` holds sentences the user typed;
  it is gitignored, so there is no copy, and losing it is final. The seeded kana deck can always be
  rebuilt — their content cannot. The command now refuses when the database holds registered entries
  or reviews, but that guard was added *after* an agent destroyed real content this way, so treat it
  as a backstop rather than permission. Stop the dev server first: a live process keeps serving the
  deleted file, which makes the loss invisible.
- **Schema change → migration in the same change.** Edit `packages/server/src/db/schema.ts`, run
  `npm run db:generate`, **read the generated SQL before applying it**, and keep schema + migration
  together. Never hand-edit a migration that has already been applied.
- **Zod on every route and every parsed boundary.** No `JSON.parse` straight into a typed variable.
- **Zero `any`.** Use `unknown` plus a narrowing guard, or model the type properly. `as` is a last
  resort and usually means the model is wrong.
- **Derive types from runtime schemas** — `z.infer<typeof X>`, `InferSelectModel<typeof table>`.
  Never maintain a hand-written twin of a schema.
- **The portability contract is not negotiable** — see [ARCHITECTURE.md](./ARCHITECTURE.md#portability-contract).
  SQLite is an implementation detail, not an assumption.
- **One focus per entry.** To drill a second focus in the same sentence, register the sentence
  twice. This keeps the model simple; it is a decision, not an oversight (ADR 0002).

## Structure

```
packages/shared/   @renshu/shared   pure logic: kana table, romaji engine, schemas, weighting
packages/server/   @renshu/server   Hono API, Drizzle schema + migrations, seed, export
packages/web/      @renshu/web      Vue 3 SPA
```

`shared` must stay dependency-light and runtime-agnostic — no Node built-ins, no DB, no HTTP. It is
imported by both the server and the browser, and its tests are the safety net for everything else.

## Standards

### TypeScript

Strict everywhere, including `noUncheckedIndexedAccess`. Arrow functions for values
(`const f = () => {}`); `function` only where the language demands it (assertion signatures).
`import type` for type-only imports (`verbatimModuleSyntax` is on).

### Naming

| Thing           | Convention        | Example                             |
| --------------- | ----------------- | ----------------------------------- |
| Folders         | lowercase         | `packages/shared/src/kana/`         |
| TS files        | camelCase         | `kanaToRomaji.ts`, `entrySchema.ts` |
| Vue components  | PascalCase        | `SegmentEditor.vue`                 |
| SQL tables      | plural snake_case | `card_stats`                        |
| SQL columns     | snake_case        | `focus_translation`                 |
| Drizzle fields  | camelCase         | `focusTranslation`                  |
| Constants       | UPPER_CASE        | `DEFAULT_SESSION_SIZE`              |
| Everything else | camelCase         |                                     |

**Module cohesion:** group related helpers by domain in one file. Do not fragment into
single-export files — `kana/romaji.ts` holding four related functions beats four files.

### Comments

English only. Explain _why_, never _what_ — if the code needs a comment to say what it does, the
names are wrong. Comment the non-obvious: a Japanese orthography rule, a Vitess-style DB quirk, a
deliberate deviation. No leftover `console.log`.

### Code style

Oxlint + Oxfmt (`.oxlintrc.json`, `.oxfmtrc.json`).

⚠️ `npm run format` formats the **entire repo**. When touching a few files, run
`npx oxfmt <paths>` instead so you don't bury your diff in unrelated churn.

## Commands

| Command                     | Purpose                                                                  |
| --------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`               | Server + web together                                                    |
| `npm run typecheck`         | Typecheck every workspace (`tsc` per package, `vue-tsc` for web)         |
| `npm run test`              | Vitest, once                                                             |
| `npm run lint` / `lint:fix` | Oxlint (+ Oxfmt on fix)                                                  |
| `npm run db:generate`       | Generate a migration from the Drizzle schema                             |
| `npm run db:migrate`        | Apply pending migrations                                                 |
| `npm run db:seed`           | Seed the local user + the full kana deck                                 |
| `npm run db:reset`          | Drop, migrate, seed. Refuses if the database holds the user's content    |
| `npm run db:backup`         | Complete snapshot to `backups/` via `VACUUM INTO`; safe with the server up |
| `npm run db:restore`        | Restore the newest snapshot (`BACKUP_FILE` to choose). Refuses if the DB is open |
| `npm run db:export`         | Dump every table to JSONL + a portable schema (see portability contract) |

## Skills

Short, binding pattern docs in `.claude/skills/`. Load the ones that match your task:

| Skill                    | Load when                                                         |
| ------------------------ | ----------------------------------------------------------------- |
| `japanese-content-model` | Touching segments, furigana, readings, romaji, or the focus range |
| `exercise-engine`        | Touching modes, card generation, grading, or selection weighting  |
| `database`               | Touching the schema, a migration, a query, or the export          |
| `api-conventions`        | Adding or changing an HTTP route                                  |
| `frontend`               | Touching the Vue app                                              |
| `testing`                | Writing tests, or deciding what a change needs to prove           |

## Future-facing constraints

- **OAuth is coming (v2).** Every user-owned row already carries `user_id`, and all identity
  resolution goes through a single seam — `getCurrentUser()` in the server. v1 returns the seeded
  local user. Do not scatter identity logic; do not add a table without `user_id`.
- **This may move to a hosted DB.** See the portability contract before writing any query or
  column type.
