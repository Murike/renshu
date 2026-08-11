# Status

**The entry point for anyone picking this up.** What exists, what's next, what changed last.
Updated at the end of every session — see [the tracking map](../.claude/docs/tracking.md).

- **Last updated:** 2026-08-11
- **Current work:** [`specs/v1-foundation`](../specs/v1-foundation/spec.md)

## Where it stands

| Step                                                         | State   |
| ------------------------------------------------------------ | ------- |
| 1 — Scaffold and documentation system                        | ✅ Done |
| 2 — `@renshu/shared`: kana table, romaji, schemas, weighting | ✅ Done |
| 3 — Database: schema, migration, seed, export                | ✅ Done |
| 4 — Server API                                               | ⏭ Next  |
| 5 — Register UI                                              | ⬜      |
| 6 — Exercise UI and stats                                    | ⬜      |
| 7 — Reconcile and end-to-end verification                    | ⬜      |

The domain logic and the store are both in place. `npm run db:reset` builds a database at
`data/renshu.db` with 204 seeded kana cards; reviews record through `recordReview`, and
`npm run db:export` writes a reloadable copy of everything. `npm run dev` boots the API on :3000 and
the SPA on :5173 with `/api` proxied through, but the API still serves only `/api/health` and the
four SPA routes are placeholders.

What is missing is the middle: no routes read or write entries yet, and nothing in the UI does
anything.

Verified at the end of step 3: `npm run typecheck` (3 workspaces), `npm run test` (160 tests),
`npx oxlint .` (clean), `npx oxfmt --check .` (clean), plus `db:reset` → `db:seed` (idempotent) →
review → `db:export` run for real.

## Next up — step 4

The API in `@renshu/server`, following the `api-conventions` skill — Zod above every handler,
`safeParse`, resource-named response keys, and `getCurrentUser()` as the only place that answers who
the user is:

- `POST /api/entries/preview` — segments in, derived reading/romaji/warnings out, for the live
  register preview;
- entries CRUD, recomputing derived fields with `deriveContent` and calling `reconcileCards` on
  every write;
- `GET /api/exercise/next` — filters in SQL, `cardWeight`/`sampleWeighted` in TypeScript;
- `POST /api/reviews`, `GET /api/stats`, `GET /api/kana`;
- integration tests against a temp SQLite file, one invalid payload per route.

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

Project created at `/Users/rsmaurique/Masel/renshu`.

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
