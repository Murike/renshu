---
name: testing
description: What to test, at which layer, and the tests this project treats as non-negotiable. Load when writing tests or deciding what a change must prove.
---

# Testing

Vitest. Tests live next to the code as `*.test.ts`.

## Layers

| Layer       | Where             | Tests                                                                                                          |
| ----------- | ----------------- | -------------------------------------------------------------------------------------------------------------- |
| Pure logic  | `packages/shared` | The kana engine, the segment invariants, the selection weighting. Fast, exhaustive, no mocks.                  |
| Integration | `packages/server` | Real routes against a real SQLite file in a temp directory — migrate, seed, exercise the API, assert the rows. |
| Component   | `packages/web`    | Behaviour and contracts — the segment editor, the save payload, the runner's reveal gate. Never layout.        |

Most of the value is in the first row. `shared` has no I/O, so there is no excuse for a shallow
test there, and everything downstream depends on it being right.

**Never mock the database.** `better-sqlite3` on a temp file is faster than the mock you'd write and
it tests what actually runs.

**`enableAutoUnmount(afterEach)` in any web test file whose component touches `window`.** Vue Test
Utils does not unmount for you, so a component from an earlier test stays alive and answers events
meant for the current one. This was a real failure: a keystroke test passed for the wrong reason
because a still-mounted runner from three tests earlier handled the key.

**Stub `fetch` by URL, not per call.** A view that fetches a session and then posts a review needs
the two to behave differently; branching on the path inside one mock keeps that readable and lets a
test assert exactly which requests were made.

## Non-negotiable

These exist because they're what silently breaks:

- **Romaji golden set** — yōon (`きゃ`→`kya`), gemination (`がっこう`→`gakkou`), `ん` before a vowel
  (`きんえん`→`kin'en`, but `あんない`→`annai`), long vowel (`ラーメン`→`raamen`), particle `は` staying `ha`, unknown
  characters passing through, a trailing `っ` not crashing.
- **Segment invariants** — `join(segments.text) === sourceText`; merging preserves the joined text;
  a merge before the focus range does not move the focus.
- **Weighting monotonicity** — more failures ⇒ strictly heavier; longer since seen ⇒ strictly
  heavier; unseen outweighs a perfect card. Assert _ordering_, never exact numbers, so the constants
  stay tunable.
- **`card_stats` is recomputable from `reviews`** — record a spread of reviews, recompute from the
  ledger, compare. This is what makes the telemetry trustworthy.
- **Card reconciliation** — an entry that loses its focus translation loses that card and **keeps**
  its review history.
- **Route validation** — for every route, one invalid payload asserting 400 with issues, and one
  happy path.
- **Seed idempotence** — seeding twice does not duplicate the kana deck.

## Style

- Test names say the behaviour: `'geminates the consonant after っ'`, not `'test romaji 3'`.
- One assertion subject per test. Table-driven cases for the kana golden set.
- New behaviour ships with a test that **fails without the change**. Write it first, watch it fail,
  then make it pass — otherwise you've tested that the test runs.
- No snapshot tests for anything a human wouldn't review.
