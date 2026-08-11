# Status

**The entry point for anyone picking this up.** What exists, what's next, what changed last.
Updated at the end of every session — see [the tracking map](../.claude/docs/tracking.md).

- **Last updated:** 2026-08-10
- **Current work:** [`specs/v1-foundation`](../specs/v1-foundation/spec.md)

## Where it stands

| Step                                                         | State   |
| ------------------------------------------------------------ | ------- |
| 1 — Scaffold and documentation system                        | ✅ Done |
| 2 — `@renshu/shared`: kana table, romaji, schemas, weighting | ✅ Done |
| 3 — Database: schema, migration, seed, export                | ⏭ Next  |
| 4 — Server API                                               | ⬜      |
| 5 — Register UI                                              | ⬜      |
| 6 — Exercise UI and stats                                    | ⬜      |
| 7 — Reconcile and end-to-end verification                    | ⬜      |

The scaffold runs and all the domain logic exists. `npm run dev` boots the API on :3000 and the SPA
on :5173 with `/api` proxied through; `/api/health` answers and the SPA shell renders its four
routes as placeholders. `@renshu/shared` is complete and tested: the kana table, the romaji engine,
the segment model with its derivations, the Zod schemas, mode eligibility, and selection weighting.

Nothing is persisted yet — no schema, no seeded deck, no routes beyond the health check.

Verified at the end of step 2: `npm run typecheck` (3 workspaces), `npm run test` (133 tests),
`npx oxlint .` (clean), `npx oxfmt --check .` (clean).

## Next up — step 3

The database layer in `@renshu/server`:

- Drizzle schema for `users`, `entries`, `cards`, `reviews`, `card_stats`, obeying the
  [portability contract](../ARCHITECTURE.md#portability-contract) — TEXT UUIDv7 keys, DB-defaulted
  ISO-8601 UTC timestamps, `user_id` everywhere;
- the generated migration, **read before it is applied**;
- an idempotent seed: the local user plus the kana deck, built from `deckKana()` so the deck and
  the converter cannot disagree;
- `db:export` writing JSONL per table plus a dialect-neutral schema;
- the test that `card_stats` is recomputable from `reviews`.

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
