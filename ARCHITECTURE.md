# Architecture

Design of record. What is actually built at any moment is in [`docs/status.md`](./docs/status.md);
this file describes the shape the system is meant to have.

## Shape

```
┌─────────────────┐        HTTP /api        ┌──────────────────┐
│  @renshu/web    │ ──────────────────────► │  @renshu/server  │
│  Vue 3 SPA      │ ◄────────────────────── │  Hono            │
└─────────────────┘                         └────────┬─────────┘
        │                                            │ Drizzle
        │            imports (pure logic)            ▼
        └────────────► @renshu/shared ◄───── SQLite (better-sqlite3)
                       kana table · romaji engine
                       schemas · selection weighting
```

`shared` is imported by both sides, so the browser derives a reading exactly the way the server
stores it. It has no Node built-ins, no DB access, no HTTP — that constraint is what makes the
kana logic testable in isolation and reusable at both ends.

## The kana table is the single source

`packages/shared/src/kana/` holds one canonical dataset covering gojūon, dakuten/handakuten, yōon,
and the foreign-sound combinations that appear in real katakana. Three things read from it, which is
the whole reason it exists:

1. **Seeding** — the built-in deck (102 kana per script) is generated from the table, not
   hand-listed. A row's `inDeck` flag excludes the two kinds of row that must exist for conversion
   but make a bad card: kana whose romaji is ambiguous with another (ぢ/づ against じ/ず) and the
   foreign-sound group, which is outside the base set. See the `japanese-content-model` skill.
2. **`kanaToRomaji()`** — greedy longest-match (yōon before base kana), plus the orthography
   rules that a lookup table alone can't express: `っ/ッ` geminates the next consonant, `ん/ン`
   is `n` but `n'` before a vowel or `y`, `ー` repeats the preceding vowel, unknown characters
   pass through untouched.
3. **`isKana()`** — used for _soft_ validation only. It never decides where furigana goes.

Adding a kana means adding one row; the deck, the transliteration, and the validation all follow.

## Content model

### Segments — how furigana is represented

A registered entry stores its text as an ordered list of **segments**:

```
segments: [ {text:"今日", reading:"きょう"}, {text:"は"}, {text:"暑", reading:"あつ"}, {text:"い"} ]
```

Every segment can carry a reading. That is the point: the system never asks "is this a kanji?",
so there are no detection heuristics to get wrong. The editor starts with one segment per
grapheme (via `Intl.Segmenter` with `ja` + grapheme granularity) and lets the user **merge**
adjacent segments into a span, which is what makes irregular compound readings representable —
今日 = きょう, 大人 = おとな — without faking a per-character split.

Invariants (enforced in `shared`, tested):

- `sourceText === segments.map(s => s.text).join('')`
- `reading = segments.map(s => s.reading ?? s.text).join('')` — derived, then stored
- `romaji = kanaToRomaji(reading)` — derived, then stored
- The **focus** is a segment index range, never a character offset. Merging changes character
  offsets; segment indices stay meaningful. `focusText` is denormalised for display and search.

If the derived reading still contains non-kana (a kanji nobody gave a reading to), the system
**warns and stores anyway**. Never reject — an incomplete entry is the user's prerogative.

### Tables

| Table        | Purpose                                                                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`      | v1 holds exactly one seeded local row. Exists now so OAuth is a swap, not a migration.                                                                                                  |
| `entries`    | The registered content: source text, segments (JSON), derived reading + romaji, focus range, focus answer, both translations, tags. `kind` is `kana` (seeded) or `custom` (registered). |
| `cards`      | One row per (entry, mode) the entry can support. Unique on that pair. Retired rather than deleted, so a mode falling out of eligibility does not orphan its reviews.                    |
| `reviews`    | Append-only event log: card, grade, timestamp. Never updated, never deleted.                                                                                                            |
| `card_stats` | Aggregate per card: seen count, per-grade counts, last seen, last grade. Upserted in the same transaction as the review.                                                                |

`reviews` is the ledger and `card_stats` is a cache of it. Every aggregate must be recomputable
from `reviews` alone — a test asserts this. That is what makes the telemetry trustworthy after a
bug, a migration, or a bad merge.

### Exercise modes

| Mode             | Prompt                | Expected answer                             | Available when              |
| ---------------- | --------------------- | ------------------------------------------- | --------------------------- |
| `romaji_to_kana` | The romaji            | The kana                                    | A reading exists            |
| `focus_meaning`  | The Japanese sentence | What the focus point means                  | `focus_translation` present |
| `writing`        | The translation       | The full Japanese, written by hand on paper | `translation` present       |

Cards are generated from these rules when an entry is written and reconciled when it is updated — an
entry that gains a focus translation gains a `focus_meaning` card; one that loses it has that card
**retired** rather than deleted, so it keeps every review it ever had and resumes where it left off
if the translation comes back. Deleting the row would orphan its reviews; history belongs to the
ledger, not the card. Card rows only disappear when the user deletes the entry itself, which is
meant to take the content and its history with it.

Seeded kana entries only ever get `romaji_to_kana`.

### Selection

Weighted random over the eligible cards — no due dates, no locked cards (ADR 0003). Weight rises
with failure rate and with time since last seen; unseen cards get a fixed high weight. The formula
is one pure, tested function in `shared` so it can be tuned in a single place, and candidates are
weighted in TypeScript rather than SQL to keep it portable and unit-testable.

Scale ceiling: this loads the candidate set into memory, which is correct up to tens of thousands
of cards. Past that, push the weighting into SQL — and write an ADR when you do.

## Server

Hono. Every route validates its input with Zod declared above the handler; failures return
`400 { error: { code, message, issues } }`. A single `onError` gives every unhandled error the same
shape. See the `api-conventions` skill for the canonical route.

Identity resolves through **one** function — `getCurrentUser()`. In v1 it returns the seeded local
user; in v2 it reads an OAuth session. Nothing else in the codebase may ask who the user is.

## Portability contract

SQLite is the current store, not an assumption. Every rule below exists so the data can leave.

- **Timestamps** are ISO-8601 UTC **TEXT**, defaulted by the database, not by application code.
- **IDs** are TEXT UUIDv7 — time-sortable, and collision-free if this data is ever merged into a
  multi-tenant database. No integer autoincrement anywhere.
- **Booleans** are INTEGER `0`/`1`, documented as such.
- **JSON** columns are TEXT with a Zod schema owning the shape.
- **No SQLite-only SQL** in application queries. Dialect-specific SQL is confined to migrations
  and to the timestamp defaults.
- **Foreign keys are enforced** (`PRAGMA foreign_keys = ON`) so the relational shape survives
  export to a database that has always enforced them.
- **`npm run db:export`** writes every table as JSONL plus a dialect-neutral schema. The promise of
  portability is kept by a script that runs, not by a paragraph in a README.

## Deferred, deliberately

OAuth (seam in place) · SRS scheduling (weighting is pluggable) · handwriting capture (the review
record can take an attachment without a schema change) · audio/TTS · deck import/export ·
multiple focus points per entry.
