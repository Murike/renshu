---
name: exercise-engine
description: Exercise modes, card generation, grading semantics, and selection weighting. Load when touching cards, reviews, card_stats, the exercise session, or how the next card is chosen.
---

# Exercise engine

## The invariant that governs everything here

**Nothing in this engine compares the user's answer to anything.** Prompt → reveal → the user
grades. No string matching, no scoring, ever. See
[ADR 0004](../../../docs/decisions/0004-self-grading-not-validation.md) before adding anything that
sounds like checking.

## Modes

| Mode             | Prompt shows              | User produces                        | Card exists when                 |
| ---------------- | ------------------------- | ------------------------------------ | -------------------------------- |
| `romaji_to_kana` | `romaji`                  | The kana                             | `reading` is non-empty           |
| `focus_meaning`  | The Japanese `sourceText` | What the focus means                 | `focus_translation` is non-empty |
| `writing`        | `translation`             | The whole sentence, by hand on paper | `translation` is non-empty       |

Seeded kana entries (`kind = 'kana'`) only ever get `romaji_to_kana`.

`writing` reveals the full Japanese with furigana **and** romaji — the user wrote on paper and needs
everything to judge themselves against.

## Card generation and reconciliation

Cards are derived from the entry, never created by hand:

- On entry write, compute the eligible mode set and insert the missing cards.
- On entry update, recompute. A mode that became eligible gets a card, or has its existing card
  un-retired. A mode that became ineligible gets its card **retired** — `retired_at` is stamped and
  the card stops being offered.
- **Cards are retired, never deleted, and `reviews` rows are never deleted.** History belongs to the
  ledger, not the card, so a retired card keeps every review it ever had and picks up where it left
  off if it comes back.

Deleting a card row would orphan its reviews — either the history cascades away or the foreign key
blocks the delete. Retirement is what makes "loses the card, keeps the history" actually possible.
The one case where card rows do disappear is the user deleting the **entry**, which is meant to take
the content and its history with it.

`cards` is unique on `(entry_id, mode)`. Rely on that constraint rather than checking first — a
retired card still occupies its slot, which is exactly why re-eligibility is an update, not an
insert.

## Grading

Exactly three grades: `success` · `partial` · `fail`.

`partial` is not a rounding error between the other two — in language learning it is the most
common and most informative outcome ("I knew the meaning but not the reading"). It gets its own
weight in selection and its own column in `card_stats`.

Recording a review is **one transaction**: append to `reviews`, upsert `card_stats`. Never one
without the other.

`reviews` is the source of truth and `card_stats` is a cache of it. Every aggregate must be
recomputable from `reviews` alone, and a test asserts exactly that. If you add a stat, add it to
the recompute path too.

## Selection

Weighted random over eligible cards — no due dates, nothing ever locked out
([ADR 0003](../../../docs/decisions/0003-weighted-random-selection.md)).

```
unseen      → UNSEEN_WEIGHT (fixed, high)
seen        → (1 + 2·failRate + 1·partialRate) × (1 + min(daysSinceLastSeen, 30) / 10)
```

Rules for touching this:

- It lives as **one pure function in `@renshu/shared`**. Tune it there; do not scatter weighting
  into a SQL query or a Vue component.
- Its tests assert _monotonicity_, not exact numbers — more failures ⇒ strictly heavier, longer
  since seen ⇒ strictly heavier. That way the constants stay tunable without rewriting tests.
- Candidates are filtered in SQL, weighted in TypeScript. This holds up to tens of thousands of
  cards; past that, push weighting into SQL and write an ADR.

A session must never dead-end: if a filter matches at least one card, it yields a session.
Within a session, avoid repeating a card until the others have been shown.
