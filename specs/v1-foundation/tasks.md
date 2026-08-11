# v1 Foundation — tasks

One step per commit. Each step ends green (`npm run typecheck && npm run test`) and updates
[`docs/status.md`](../../docs/status.md).

## 1 — Scaffold and documentation system

- [x] Workspaces, tsconfigs, oxlint/oxfmt, vitest
- [x] `CLAUDE.md`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, `README.md`
- [x] `.claude/docs/tracking.md` — the tracking map
- [x] Skills: japanese-content-model, exercise-engine, database, api-conventions, frontend, testing
- [x] ADRs 0001–0006
- [x] This spec

## 2 — `@renshu/shared`

- [x] Canonical kana table (gojūon, dakuten, handakuten, yōon, foreign-sound combinations)
- [x] `kanaToRomaji()` + `isKana()` + `unreadCharacters()`, golden tests
- [x] Segment and entry Zod schemas; `deriveContent()` deriving reading, romaji, focus text, warnings
- [x] `segmentize()` over `Intl.Segmenter`, merge/split/`mergeWithFocus` helpers
- [x] `eligibleModes()` — which cards an entry supports
- [x] Selection weighting + `pickWeighted`/`sampleWeighted`, monotonicity tests

## 3 — Database

- [x] Drizzle schema: `users`, `entries`, `cards`, `reviews`, `card_stats`
- [x] CHECK constraints for every literal union, built from the shared const arrays
- [x] Generated migration, reviewed before applying
- [x] `updated_at` triggers, applied idempotently by `db:migrate` (ADR 0007)
- [x] Card reconciliation: retire rather than delete, revive with history intact
- [x] `recordReview` — ledger + aggregate in one transaction
- [x] Seed: local user + full kana deck, idempotent
- [x] `db:export` → JSONL per table + schema and manifest derived from live metadata
- [x] Test: `card_stats` recomputable from `reviews`, and the export round-trips

## 4 — Server API

- [x] `getCurrentUser()` seam via middleware, `onError`, error shape
- [x] `parseBody`/`parseQuery` so malformed JSON is a 400, not a 500
- [x] `POST /api/entries/preview`
- [x] Entries CRUD with derived-field recompute and card reconciliation
- [x] PATCH merge semantics: absent = unchanged, `null` = clear
- [x] `buildPrompt` in shared — prompts that cannot carry their own answer
- [x] `GET /api/exercise/session` (a batch, not `next` — see docs/status.md), `POST /api/reviews`,
      `GET /api/stats`, `GET /api/kana`
- [x] Integration tests on a temp SQLite file, invalid payload per route

## 5 — Register UI

- [x] Typed API client validating every response against a shared schema
- [x] `RubyText.vue` — real `<ruby>` markup, focus highlighted
- [x] `SegmentEditor.vue` — grapheme chips, per-chip readings, merge/split, one selection driving
      both merge and focus
- [x] `splitWithFocus` in shared — the missing mirror of `mergeWithFocus`
- [x] Focus range selection
- [x] Answer and translation fields
- [x] Live ruby + romaji preview with the soft warning, derived locally from shared
- [x] Save, with the confirmation naming the cards it created
- [x] Component tests: the editor's contract, and the save payload

## 6 — Exercise UI and stats

- [x] Mode and filter picker
- [x] Session runner: prompt → reveal → three-way grade, keyboard shortcuts
- [x] Grade buttons do not exist before the reveal, rather than being disabled
- [x] A grade that fails to record holds the card instead of vanishing
- [x] Session summary with what was not fully recalled
- [x] Library: browse, search, edit the text fields, delete
- [x] Stats page: totals and per-mode rollups
- [x] Component tests for the runner, the library, and the reveal gate

Not editable in v1: re-segmenting an entry (its furigana and focus). Delete and register it again —
recorded in Deferred in the spec.

## 7 — Reconcile

- [x] Every acceptance criterion walked against a running server, results recorded in the spec's
      [Verification](./spec.md#verification) table
- [x] `card_stats` recomputed from the exported ledger by an independent script
- [x] Portability proof: `schema.sql` applied to an empty database, all JSONL loaded, counts matched
- [x] Weighted selection measured: 3.12:1 against the predicted 3:1
- [x] `README` quickstart verified from a clean `git clone`
- [x] Spec marked Shipped, `docs/status.md` updated

v1 is done. What it deliberately does not do is in the spec's out-of-scope section and in
[ARCHITECTURE.md](../../ARCHITECTURE.md#deferred-deliberately).
