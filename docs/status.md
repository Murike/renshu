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
| 4 — Server API                                               | ✅ Done |
| 5 — Register UI                                              | ⏭ Next  |
| 6 — Exercise UI and stats                                    | ⬜      |
| 7 — Reconcile and end-to-end verification                    | ⬜      |

**The whole backend works.** Everything can be driven over HTTP: register content with furigana,
build a weighted practice session, grade a card, watch the telemetry move, read the stats.

Only the UI is missing. `npm run dev` boots the API on :3000 and the SPA on :5173 with `/api`
proxied, but the four SPA routes are still placeholders.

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

Verified at the end of step 4: `npm run typecheck` (3 workspaces), `npm run test` (210 tests),
`npx oxlint .` (clean), `npx oxfmt --check .` (clean), plus every route exercised with `curl`
against the real server.

## Next up — step 5

The register UI, following the `frontend` skill. The segment editor is the one genuinely complex
component and its contract is written down there: paste → one chip per grapheme via
`Intl.Segmenter` → a reading input per chip → merge adjacent chips into a span → select the focus
range → live ruby + romaji preview via `POST /api/entries/preview` → save.

The API work already removed most of the risk: derivations, prompt construction and merge semantics
are server-side and tested, so the UI is presentation plus the editor's interaction model.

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
