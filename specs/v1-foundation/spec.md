# v1 Foundation — register and exercise

- **Status:** Shipped
- **Date:** 2026-08-09
- **Verified:** 2026-08-11 — see [Verification](#verification)

## Problem

Learning Japanese from generic decks means drilling what someone else decided was important. The
things that are actually hard are personal: a sentence from a game, a word that refuses to stick, a
reading that keeps slipping. Existing tools either won't take arbitrary content or force it through
their own idea of what a card is — most notably by guessing where furigana belongs and getting it
wrong exactly on the words worth studying.

## Outcome

Two interfaces over one store of content.

**Register** captures anything the user pastes, with furigana placed by hand on any symbol, a
chosen focus point, and translations of both the sentence and the focus.

**Exercise** drills that content — plus a built-in deck of every kana and combination — in three
modes, with the user grading themselves.

## Behaviour

### Register

1. Paste a word or a sentence.
2. The text splits into one chip per symbol. Any chip can take a reading; adjacent chips can be
   merged so one reading covers several symbols (今日 → きょう).
3. Select the focus point — the part being learned.
4. Enter the answer for the focus, the translation of the whole text, and the translation of the
   focus. All three are required — a translation is always stored, and the focus always gets its
   own. The **answer** is the user's own statement of what they meant to be able to produce; since
   the platform never marks an answer, that is the reference they grade themselves against on
   reveal, and it is shown in every mode.
5. A live preview shows the finished ruby text and the derived romaji, warning (never blocking) if
   something still has no reading.
6. Save. Reading and romaji are derived and stored; the entry's exercise cards are created.

### Exercise

Pick the modes and filters, then run a session:

| Mode                  | Prompt                | The user produces                            |
| --------------------- | --------------------- | -------------------------------------------- |
| Romaji → kana         | The romaji            | The kana                                     |
| Japanese → meaning    | The Japanese sentence | What the focus point means                   |
| Translation → writing | The translation       | The whole sentence, written by hand on paper |

Each card: prompt → **reveal** → grade **success / partial / fail**. The platform never checks the
answer ([ADR 0004](../../docs/decisions/0004-self-grading-not-validation.md)). A session ends with a
summary.

### Built-in content

Every hiragana and katakana, including dakuten, handakuten, and yōon combinations, seeded as
entries that behave exactly like registered ones — same cards, same telemetry, same weighting.

### Telemetry

Per entry: when it was created. Per card: how often it was seen, how many of each grade, when it
was last seen. Every review is kept as an event, so any aggregate can be recomputed.

## Acceptance criteria

- [x] A pasted sentence can be given per-symbol furigana, including a reading spanning two symbols
- [x] The focus range survives a merge that happens before it in the text
- [x] Reading and romaji are derived identically in the browser preview and in the stored row
- [x] An entry with a kanji left unread saves, with a warning
- [x] The kana deck seeds both scripts and does not duplicate on a second seed
- [x] All three modes run, reveal, and record a grade
- [x] `writing` reveals furigana _and_ romaji; `focus_meaning` does **not** show furigana on the focus
- [x] Grading writes a review event and moves `card_stats` in the same transaction
- [x] `card_stats` recomputed from `reviews` matches the stored aggregate
- [x] A card graded `fail` is more likely to reappear than one graded `success`
- [x] `npm run db:export` produces JSONL that loads into another database with row counts intact

## Verification

Checked on 2026-08-11 against a running server on a throwaway database, not only through the test
suite. Where a criterion is also pinned by a test, both are listed — the test is what keeps it true.

| Criterion | How it was shown |
|---|---|
| Per-symbol furigana with a span | Posted 今日は暑いです; the stored row kept `{今日, きょう}` as one segment alongside per-character `{暑, あつ}` |
| Focus survives a merge | Focus `[3,5)`→`[2,4)` across a merge and back to `[3,5)` across the split, still resolving to 暑い, text unchanged |
| Preview matches the row | `deriveContent` run standalone produced byte-identical `reading`, `romaji`, `focusText`, `sourceText` to the stored row; the browser imports that same module (confirmed in Vite's compiled output) |
| Unread kanji warns, never blocks | 新しい with no reading on 新 saved 201 with `unread_characters: ["新"]` |
| Kana deck seeds and is idempotent | 102 hiragana + 102 katakana, 204 distinct; a second `db:seed` added 0 and reported 204 already present |
| Three modes run and record | All three cards present for one entry; three grades recorded, tally reached `seen 3, fail 2, last partial` |
| Prompts leak nothing | `focus_meaning` prompt had no reading inside the focus but kept きょう outside it and no "hot"; `writing` prompt was translation-only, its reveal carried furigana, reading and romaji; `romaji_to_kana` prompt contained no kana |
| Ledger and aggregate move together | Aggregate timestamp equalled the review's own `reviewedAt`; a review for an unknown card 404s without writing. Rollback-on-failure is pinned by `db.test.ts` |
| `card_stats` recomputable | Recomputed from the exported `reviews.jsonl` **in a separate script**, not by the app's own function; every column matched, and no aggregate row existed without reviews behind it |
| Failures reappear more often | Two entries, one graded `fail` throughout and one `success`; 400 single-card draws gave 303 vs 97 — **3.12:1** against the 3:1 the weighting predicts — and the recalled card was never locked out |
| Export is portable | `export/schema.sql` applied to an empty SQLite file, then all five JSONL files loaded: 1 / 206 / 210 / 3 / 1 rows, matching the manifest exactly, with a sample row's segments intact |

The README quickstart was run from a fresh `git clone`: `npm install` → `npm run db:reset` (204 entries,
204 cards) → `npm run dev`, then `/api/health` plus all four SPA routes answering 200, and
`npm run typecheck` and `npm run test` (262) green in the clone.

## Out of scope

OAuth · SRS scheduling · handwriting capture · audio · deck import/export · multiple focus points
per entry · mobile-specific layout.

**Re-segmenting an existing entry.** The library edits the text fields — the answer, both
translations, tags and notes — but not the segments, their readings, or the focus range. Redoing
those means rebuilding the whole editor state for an entry, and the cheap path is to delete and
register it again. The API already supports it (`PATCH` accepts `segments` and `focus`), so this is a
UI gap rather than a missing capability.
