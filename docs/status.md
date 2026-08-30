# Status

**The entry point for anyone picking this up.** What exists, what's next, what changed last.
Updated at the end of every session — see [the tracking map](../.claude/docs/tracking.md).

- **Last updated:** 2026-08-30
- **Current work:** none — [`specs/v1-foundation`](../specs/v1-foundation/spec.md) is **shipped and
  verified**. Pick the next thing from [What v1 does not do](#what-v1-does-not-do).

## Where it stands

**v1 is done and in regular use.** `npm run dev` boots the API on :3000 and the SPA on :5173, and all
four screens work: register content with per-symbol furigana, practise it in three modes with
self-grading, browse and edit what is stored, and read the telemetry.

The code lives at **`github.com/Murike/renshu`** (public), `main` tracking `origin/main`. Note what
that does *not* cover: `data/`, `backups/` and `export/` are gitignored on purpose, so pushing backs
up the project and never the user's own content. `npm run db:backup` is what protects that, and only
once a snapshot is copied off the machine.

Every acceptance criterion was walked against a running server, not only through the test suite — the
evidence for each is in the spec's [Verification table](../specs/v1-foundation/spec.md#verification).
All seven build steps are complete:

| Step                                                         | State   |
| ------------------------------------------------------------ | ------- |
| 1 — Scaffold and documentation system                        | ✅ Done |
| 2 — `@renshu/shared`: kana table, romaji, schemas, weighting | ✅ Done |
| 3 — Database: schema, migration, seed, export                | ✅ Done |
| 4 — Server API                                               | ✅ Done |
| 5 — Register UI                                              | ✅ Done |
| 6 — Exercise UI and stats                                    | ✅ Done |
| 7 — Reconcile and end-to-end verification                    | ✅ Done |

### The API

| Route                        | Purpose                                                      |
| ---------------------------- | ------------------------------------------------------------ |
| `POST /api/entries/preview`  | Derives reading, romaji, focus text and warnings; no writes   |
| `GET/POST /api/entries`      | List (kind, search, tag, paging) and create                   |
| `GET/PATCH/DELETE /api/entries/:id` | Read, shallow-merge update, delete                    |
| `GET /api/exercise/session`  | A weighted batch of cards, each with a prompt and its reveal  |
| `POST /api/reviews`          | Records a grade, returns the updated tally                    |
| `GET /api/stats`             | Rollups overall and per mode                                  |
| `GET /api/kana`              | The reference chart (126 rows, 102 in the deck)               |

Gates, all green as of the last update: `npm run typecheck` (3 workspaces), `npm run test`
(**295** — 144 shared, 99 server, 52 web), `npx oxlint .`, `npx oxfmt --check .`, `npm run build`.
Verified from a fresh `git clone` too, so the README quickstart is the real path.

## What v1 does not do

Nothing here is broken or half-built — these were scoped out on purpose, and each has a note saying
why. Any of them is a reasonable next feature.

| Gap | Where the reasoning is |
|---|---|
| **OAuth / more than one user** | The seam exists: `getCurrentUser()` is the only thing that knows who the user is, and every table already carries `user_id`. [ARCHITECTURE](../ARCHITECTURE.md#server) |
| **SRS scheduling** | Weighted random instead, deliberately. `reviews` and `card_stats` already hold everything a scheduler needs, so this is a new selection strategy, not a migration. [ADR 0003](./decisions/0003-weighted-random-selection.md) |
| **Re-segmenting an existing entry** | The library edits the text fields; changing furigana or the focus means delete and register again. The API already accepts `segments`/`focus` on PATCH, so this is a UI gap only. [spec](../specs/v1-foundation/spec.md#out-of-scope) |
| **Handwriting capture** | The writing mode is paper-and-reveal by design. The review record can take an attachment later without a schema change. [ADR 0004](./decisions/0004-self-grading-not-validation.md) |
| **Answer checking of any kind** | Not a gap — a product invariant. Read [ADR 0004](./decisions/0004-self-grading-not-validation.md) before "fixing" it. |
| Audio/TTS · deck import/export · multiple focus points per entry · mobile layout | [ARCHITECTURE](../ARCHITECTURE.md#deferred-deliberately) |

Two smaller things worth doing when there is real usage:

- **Tune the weighting constants.** They are a first guess, all named in one file, and the tests assert
  ordering rather than values so tuning will not break them. Measured behaviour today: a card failed
  throughout is drawn ~3.1× as often as one recalled.
- **Session size is fixed per run** (a field on the setup screen, default 12). If that feels wrong in
  practice, make it a stored preference.

Known and accepted: `npm audit` reports 4 moderate advisories from the esbuild bundled inside
`drizzle-kit`, a local-only CLI whose dev server is never started. The only "fix" is a 13-minor
downgrade. Revisit when `drizzle-kit` updates its own dependency.

## Changed 2026-08-16 — gitignore audit, and the project went remote

- **The repository has a remote**: `github.com/Murike/renshu`, public, `main` tracking `origin/main`.
  The first push carried the whole history. Two things about it were checked rather than assumed:
  every path in every commit was tested against the ignore rules (nothing ever committed would be
  ignored today, so no `git rm --cached` repair was needed), and a real clone confirmed the rules
  travel with the repo and that `data/`, `backups/` and `export/` arrive absent — the app creates
  them on first use.
- **Ignore gaps closed.** The one that mattered: `.claude/settings.local.json` was covered only by a
  global ignore on one machine, so a fresh clone elsewhere could have committed it. Also added
  `coverage/`, a `*.db`/`-wal`/`-shm` catch-all for scratch databases outside `data/` and `backups/`,
  `*.tmp.ts` for the throwaway probes that have to live inside the repo to resolve `drizzle-orm`, and
  the usual editor and tooling noise. Verified that no rule shadows a tracked file — in particular
  `drizzle/meta/_journal.json` stays visible, since ignoring it would break the next `db:generate`.
- Dropped the absolute home path from this file; deliberately left `.npmrc` and certificate patterns
  alone, the first because a project one is legitimately committed and the second because it belongs
  with the OAuth work.

Two notes for whoever picks this up. The repo being **public** matters because this changelog and the
commit messages narrate the data-loss incident below by name — that is deliberate, since the guards
only make sense with their reason attached, but it is worth knowing it is world-readable. And there
is **no LICENSE**, which on a public repo means all rights reserved by default.

## Changed 2026-08-12 — db:backup and db:restore

One command each way, because "back up the data dir" turned out to be unsafe advice.

- **`npm run db:backup`** — `VACUUM INTO` a single file in `backups/`. Safe with the server running.
  This matters more than it sounds: WAL mode means recent writes can still be in `renshu.db-wal`, and
  on the live database that WAL was **larger than the database itself** — so `cp renshu.db backup.db`
  would have silently dropped everything registered recently. A test pins the difference by comparing
  a byte copy against a snapshot.
- **`npm run db:restore`** — newest snapshot by default, `BACKUP_FILE` to choose. It refuses when
  anything still holds the database open, snapshots whatever it is about to replace (so a restore is
  reversible), clears stale sidecars, and re-runs migrations so an older snapshot regains its
  triggers. It restores via `VACUUM INTO` too, so a source with its own uncheckpointed WAL — a
  hand-made `cp -a data/` — comes across complete.
- Both share `db/guards.ts` with `db:reset`: `inspectContent`, `holdsIrreplaceableContent`,
  `hasExclusiveAccess`, `databaseProblem` (which refuses to restore a file that is not a renshu
  database, or is corrupt).

**The lock detection was measured rather than assumed, and the first design was wrong.** In WAL mode
`BEGIN EXCLUSIVE` and `wal_checkpoint(TRUNCATE)` both succeed with a server attached; only
`PRAGMA locking_mode = EXCLUSIVE` followed by a write returns `SQLITE_BUSY`. The table is in the
`database` skill. A second finding from the same test: the probe needs a short busy timeout, or it
blocks five seconds before answering.

Verified against the real running server: `db:backup` captured all 11 entries while it was up, and
`db:restore` refused with the server attached and left the database untouched. The success path was
proven on an isolated database — backup, diverge, restore, and the replaced state recoverable.

Still missing: `db:import` (restoring from the JSONL export). `db:export` remains the
get-out-of-SQLite artifact; backup/restore is the round trip.

## Changed 2026-08-12 — script labelling, and a data-loss guard

Two things, one of them a mistake worth recording rather than burying.

### The romaji prompt now says which script it wants

Asked how the `romaji_to_kana` mode distinguished hiragana from katakana, the answer was: **it
didn't.** Every kana is seeded once per script, so か and カ both prompted `ka` with different
expected answers — all 102 deck kana, 204 cards, byte-identical prompts. It leaned on self-grading to
paper over an ambiguity that is exactly why ぢ/づ are excluded from the deck.

`buildPrompt` now carries `script` on the `romaji_to_kana` variant, and the runner shows ひらがな /
カタカナ with the ask adapting ("Write this in katakana"). Registered content keeps `script: null` —
its reading is the user's own furigana and may legitimately mix scripts.

The test that should have caught it was checking the wrong level: `deckKana()` returns the 102 **table
rows**, whose romaji are unique by construction, while the seed fans each into **two** entries. Its
name claimed "no prompt is ambiguous", which was false of the actual deck. It now says what it
proves, and a seed-level test in `db.test.ts` asserts `(script, romaji)` is unique **and** that romaji
alone is not — so anyone who "fixes" the duplication by dropping a script has to do it deliberately.

### `db:reset` no longer destroys the user's content

While verifying the above I ran `npm run db:reset` against the default database, as I had during
earlier steps. It deleted an entry the user had registered themselves (大丈夫). `data/` is gitignored,
so there was no copy, and it is gone.

A stale dev server kept the deleted file open and went on serving it, so requests looked fine against
a database that no longer existed — which is how the loss stayed invisible and how one verification
run reported results from a phantom file.

Fixed at the root rather than by resolving to be careful:

- `db:reset` **refuses** when the database holds registered entries or review history, printing how
  to keep the content, how to experiment on a throwaway file, and how to insist.
- `RENSHU_FORCE_RESET=1` insists, and **exports a backup first**, saying where. An env var rather
  than a flag because npm swallows `--force` passing through the workspace script.
- `exportRoot()` is now the single place that decides where exports go, so a run pointed at
  `EXPORT_DIR` cannot write into the repository — a bug the first version of the backup had.
- `CLAUDE.md` gained a hard rule: never point `db:reset` at the default database, stop the dev server
  first, and use `DATABASE_PATH` for anything being verified. The `database` skill carries the
  detail, including the stale-process trap.

## Changed 2026-08-11 — step 7 (reconcile)

No product code changed. Every acceptance criterion was walked against a running server on a
throwaway database, and the evidence recorded in the spec's
[Verification table](../specs/v1-foundation/spec.md#verification). The three checks that were more
than a restatement of the test suite:

- **`card_stats` recomputed by an independent script**, reading the exported `reviews.jsonl` rather
  than calling the app's own `recomputeTally`. Every column matched, and no aggregate row existed
  without reviews behind it. A test asserting `stored === recompute()` cannot catch a bug shared by
  both; this can.
- **The export loaded into a database built from its own `schema.sql`** — applied to an empty SQLite
  file, then all five JSONL files inserted: 1 / 206 / 210 / 3 / 1 rows, matching the manifest, with a
  sample row's segments intact. That is the portability contract demonstrated end to end rather than
  asserted.
- **The weighting measured, not assumed.** Two entries, one graded `fail` throughout and the other
  `success`, then 400 single-card draws: 303 vs 97 — **3.12:1** against the 3:1 `cardWeight`
  predicts — and the recalled card was never locked out, which is the point of having no due dates.

Also verified from a fresh `git clone`: `npm install` → `db:reset` → `dev`, all four routes answering,
and both gates green in the clone. The spec is marked Shipped and `docs/status.md` now leads with what
v1 deliberately does not do, so the next person starts from a decision rather than a guess.

## Changed 2026-08-11 — step 6

The exercise runner, the library and the stats page. 22 more component tests (48 in `web`).

- **The reveal gate is structural.** Before revealing, the grade buttons are not disabled — they do
  not exist, and the keyboard handler ignores `1`/`2`/`3`. A test asserts both, because "disabled"
  is a style and absence is a guarantee.
- **The three grades are equals.** Same size, same weight, `partial` as easy to hit as `success`
  (ADR 0004). Keyboard: space reveals, `1`/`2`/`3` grade — drilling is repetitive enough that a mouse
  round trip per card decides whether this gets used daily.
- **A grade that fails to record holds the card** and says so, rather than advancing. A silently
  dropped grade is worse than an interruption, because the telemetry is the whole point.
- **The summary lists what was not fully recalled**, which is the reason the telemetry exists.
- **Library** browses, searches and edits the text fields, and deletes with a confirmation naming what
  goes with it. Emptying a field sends `null` (clear), never `""` — the semantics from step 4, now
  exercised from the UI side too.
- **Stats** shows totals and a per-mode table, with a note that the numbers are recomputable from the
  ledger rather than being the only copy.

A test-isolation bug caught here, now in the `testing` skill: Vue Test Utils does not unmount for you,
so a still-mounted `ExerciseView` from an earlier test was answering keystrokes meant for the current
one — a keyboard test passed for entirely the wrong reason. `enableAutoUnmount(afterEach)` is now
required in any web test file whose component touches `window`.

Scope note: **re-segmenting an existing entry is not editable in v1.** The library edits the text
fields; changing furigana or the focus means delete and register again. The API already supports it,
so this is a UI gap, recorded in the spec's out-of-scope section rather than left implicit.

## Changed 2026-08-11 — step 5

The register screen, 30 component tests in a new `web` vitest project (jsdom + the Vue plugin).

- **`SegmentEditor.vue`** — the one genuinely complex component. Chips are graphemes via
  `Intl.Segmenter`; each has a reading input where empty means *no* reading rather than an empty one;
  one selection concept drives both actions ("Merge selected" and "Set as focus"), and only a
  contiguous run qualifies for either.
- **`splitWithFocus` added to shared.** `mergeWithFocus` existed, but splitting a chip *before* the
  focus would have shifted every later index and moved the focus silently — the exact bug the merge
  helper was written to prevent, missing its mirror. Now symmetric, with tests for both directions.
- **`RubyText.vue`** uses real `<ruby>`/`<rt>` markup rather than positioned spans: it survives
  copy-paste and screen readers handle it.
- **The preview derives locally** with the same `@renshu/shared` functions the server stores with, so
  it cannot disagree with the stored row and there is no request per keystroke. Verified in the
  browser pipeline: the compiled module really does
  `import { deriveContent, segmentize } from ".../packages/shared/src/index.ts"`.
  `POST /api/entries/preview` remains the same derivation for callers that are not this app.
- **The save sends no derived fields** — segments, focus and translations only. A test asserts the
  payload has no `sourceText`, `reading`, `romaji` or `focusText`, because sending them is how two
  ends start to disagree.
- **The API client validates every response** against a shared schema instead of casting.

A usability subtlety, now in the `frontend` skill: merging concatenates what each part *contributed*,
so typing `きょう` on 今 and then merging with 日 gives `きょう日` — correct, since the unread 日
contributed itself. The natural order is merge first, then read the span; the unread-character warning
catches it either way. Two of my first test attempts failed on exactly this, which is how it got
documented.

## Changed 2026-08-11 — step 4

The API, 50 route tests against temp databases. Three bugs the tests caught, all worth knowing:

- **PATCH could not clear a field.** `EntryPatchSchema` came from `.partial()`, which makes a field
  optional but *not* nullable — so `{"focusTranslation": null}` was rejected outright. And
  `updateEntry` merged with `??`, which treats `null` as absent, so even once accepted it would have
  been a silent no-op. Absent now means unchanged and `null` means clear, with `merged()` doing the
  distinction explicitly. Both traps are written up in the `api-conventions` skill.
- **Malformed JSON returned 500.** `c.req.json()` throws, and the throw reached `onError`. Every
  route now goes through `parseBody`/`parseQuery` in `http/validate.ts`, which turns that into a
  `400 malformed_json` and gives all routes one error shape. The skill's canonical snippet was
  updated, since it showed the pattern that has this hole.
- Also removed the placeholder `app.test.ts`; its health check lives in `routes/api.test.ts`.

Design notes:

- **`buildPrompt` lives in `@renshu/shared`**, not the server or the web app. A prompt is built from
  an entry with the answer removed — `focus_meaning` strips the furigana *inside the focus range*
  only, since reading the focus is the exercise while the surrounding context is there to be read.
  Tests assert the prompt never contains the answer, at the shared level and again over HTTP.
- **`GET /api/exercise/session` rather than `/next`** (the plan said `next`). A batch is where the
  "no repeats until the others have been shown" rule already lives — `sampleWeighted` — whereas
  serving one card at a time needs either client-supplied exclusions on every request or server-side
  session state. Fewer round trips, and the rule stays in one tested function.
- **Identity resolves in middleware**, so `getCurrentUser()` is the only thing that knows who the
  user is and swapping in OAuth touches `auth.ts` alone.
- A card belonging to another user gets a **404, not a 403** — a 403 confirms the id exists.

## Changed 2026-08-11 — step 3

The database layer, 29 integration tests against real SQLite files in temp directories.

- **Schema** — `users`, `entries`, `cards`, `reviews`, `card_stats`, obeying the portability
  contract: TEXT UUIDv7 keys, DB-defaulted ISO-8601 UTC timestamps, `user_id` from the first
  migration, JSON as TEXT. Drizzle's `enum` option is types-only, so every literal-union column also
  gets a real CHECK built from the same `@renshu/shared` array — the DB constraint and the union
  cannot drift.
- **`updated_at` by trigger** (ADR 0007), applied by `db:migrate` with `IF NOT EXISTS` rather than
  written into a migration, because Drizzle recreates tables for some SQLite `ALTER`s and that drops
  their triggers. A test asserts the refresh actually happens.
- **Cards are retired, not deleted.** This resolved a contradiction in the previous docs: they said
  an ineligible mode "loses its card" *and* that reviews are never deleted, which cannot both hold —
  a deleted card row orphans its reviews. `reconcileCards` stamps `retired_at`, and a mode that
  becomes eligible again reuses the same row with its history intact.
- **`recordReview`** appends to the ledger and upserts the aggregate in one transaction, stamping the
  aggregate with the timestamp the database wrote for the review so the two agree exactly.
- **Seed** from `deckKana()` — 204 entries (102 kana × 2 scripts), each with its `romaji_to_kana`
  card. Idempotent by comparing `(script, source_text)`, so it also picks up new kana later.
- **`db:export`** writes JSONL per table plus a schema, manifest and README derived from live Drizzle
  metadata. A test reloads the export into a second database and compares row counts.
- Fixed a real bug found while running the commands: paths resolved against `cwd`, so running a
  script from the repo root and from `packages/server` created two different databases. Both now
  resolve from the workspace root.

## Changed 2026-08-10 — step 2

`@renshu/shared`, complete and pure (no Node built-ins, no DB, no HTTP), 131 tests:

- **`kana/table.ts`** — one dataset of 126 rows: gojūon, dakuten, handakuten, yōon, and the
  foreign-sound combinations. 102 per script become the seeded deck (204 cards); the other 24 rows
  exist only so real text converts. `inDeck` is false where romaji is ambiguous (ぢ/づ against じ/ず) or the row is
  outside the base set, and a test asserts every deck kana has unique romaji so no prompt has two
  right answers.
- **`kana/romaji.ts`** — `kanaToRomaji` (greedy longest-match, っ gemination including the `t`
  before `ch` in matcha, `n`/`n'`, `ー`, non-kana passthrough), `isKana`, and `unreadCharacters`
  for the soft warning.
- **`content/segments.ts`** — `segmentize` over `Intl.Segmenter`, merge/split, `remapFocus`, and
  `mergeWithFocus` so a caller cannot merge without carrying the focus. `deriveContent` returns
  everything the preview and the stored row need, warning about unread kanji rather than refusing.
- **`content/schemas.ts`** — Zod for segments, focus, draft, patch, preview. The focus check
  delegates to `focusProblem` so the schema and the server cannot disagree about validity.
- **`exercise/cards.ts`** — `eligibleModes`, the single rule for which cards an entry supports.
- **`exercise/weighting.ts`** — `cardWeight` plus `pickWeighted`/`sampleWeighted` with injected
  randomness. Constants are named and live in one place; the tests assert ordering, not values.

Docs corrected while building: two skills claimed あんない → `an'nai`, which is wrong — the
apostrophe is only for the ambiguous case (before a vowel or `y`, きんえん → `kin'en`); あんない is
`annai`. The `focusAnswer` field's meaning was ambiguous in the requirements and is now pinned in
the spec and in `schemas.ts`: it is the user's own statement of the target, which is what they grade
themselves against.

## Changed 2026-08-09 — step 1

Project created.

- Three npm workspaces (`shared`, `server`, `web`) under strict TypeScript, each typechecking
  itself (no project references — they force `composite`, which forbids `noEmit`, for no benefit at
  this size). Oxlint + Oxfmt, Vitest with one project per package.
- Full documentation system: `CLAUDE.md`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, `README.md`, the
  tracking map at `.claude/docs/tracking.md`, six skills, and ADRs 0001–0006 recording the design
  decisions (stack, furigana model, selection, self-grading, portability, TypeScript version).
- `specs/v1-foundation` written with acceptance criteria and a per-step task list.
- Server skeleton: app factory (so tests mount it without a listening socket), the shared error
  shape and `onError`, `/api/health`.
- Web skeleton: Vue 3 + vue-router shell with the four routes as placeholder views, and the base
  stylesheet that sets the larger type scale Japanese glyphs need.

## Open questions

None blocking. Worth revisiting:

- The weighting constants in ADR 0003 are a first guess. Tune them once there's a few weeks of
  review history; the monotonicity tests are written so tuning doesn't break them.
- Session size is fixed. If sessions feel too long or short in practice, make it a setting.
- `npm audit` reports 4 moderate advisories, all from the esbuild version bundled inside
  `drizzle-kit`. The advisory concerns esbuild's dev server, which `drizzle-kit` never starts, and
  the only "fix" is a 13-minor downgrade of a local-only CLI. Left alone deliberately; revisit when
  `drizzle-kit` updates its own dependency.
