# v1 Foundation — register and exercise

- **Status:** In progress
- **Date:** 2026-08-09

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

- [ ] A pasted sentence can be given per-symbol furigana, including a reading spanning two symbols
- [ ] The focus range survives a merge that happens before it in the text
- [ ] Reading and romaji are derived identically in the browser preview and in the stored row
- [ ] An entry with a kanji left unread saves, with a warning
- [ ] The kana deck seeds both scripts and does not duplicate on a second seed
- [ ] All three modes run, reveal, and record a grade
- [ ] `writing` reveals furigana _and_ romaji; `focus_meaning` does **not** show furigana on the focus
- [ ] Grading writes a review event and moves `card_stats` in the same transaction
- [ ] `card_stats` recomputed from `reviews` matches the stored aggregate
- [ ] A card graded `fail` is more likely to reappear than one graded `success`
- [ ] `npm run db:export` produces JSONL that loads into another database with row counts intact

## Out of scope

OAuth · SRS scheduling · handwriting capture · audio · deck import/export · multiple focus points
per entry · mobile-specific layout.

**Re-segmenting an existing entry.** The library edits the text fields — the answer, both
translations, tags and notes — but not the segments, their readings, or the focus range. Redoing
those means rebuilding the whole editor state for an entry, and the cheap path is to delete and
register it again. The API already supports it (`PATCH` accepts `segments` and `focus`), so this is a
UI gap rather than a missing capability.
