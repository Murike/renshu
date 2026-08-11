# 0002 — Furigana as per-character, mergeable segments

- **Status:** Accepted
- **Date:** 2026-08-09

## Context

The requirement was explicit: _"each symbol must support furigana, to avoid creating rules and
fixes to determine if an actual kanji or not"_. The user does not want the system guessing which
characters need readings — every guess is a rule, every rule has exceptions, and the exceptions
become bugs the user has to work around while trying to study.

The complication is that Japanese readings do not always align to single characters. 今日 reads
きょう as a unit; 大人 reads おとな. Strict one-slot-per-character would force the user to invent a
split — 今[きょ] 日[う] — that is simply false, and that falsehood would then flow into the derived
reading and the romaji.

## Decision

Text is stored as an ordered list of **segments**, each with optional `reading`. The editor starts
with one segment per grapheme (`Intl.Segmenter`, `ja`, grapheme granularity) and lets the user
**merge adjacent segments into a span** that carries a single reading. Merged spans can be split
back.

The **focus point is a segment index range**, not a character offset, because merging changes
character offsets while segment indices remain meaningful.

**One focus per entry.** To drill a second focus in the same sentence, register the sentence again.

## Consequences

- No kanji detection anywhere in the write path. `isKana()` exists, but only to raise a
  _non-blocking_ warning when a derived reading still contains unreadable characters.
- 今日 and 大人 are representable truthfully, and so is anything else the user decides is one unit.
- `sourceText` becomes a derived value (`segments.map(s => s.text).join('')`) and is asserted as an
  invariant, not trusted as independent input.
- The segment editor is the most complex component in the app. That complexity is the price of the
  requirement and it is paid in one place.
- One focus per entry keeps `entries` flat — no join table, no per-focus card fan-out. The cost is
  a duplicated sentence when the user wants two focuses, which is cheap.

## Alternatives

- **Strictly one slot per character** — simpler model and editor, but it makes compound readings
  unrepresentable without lying about them. Rejected.
- **Ruby markup in a text field** (`今日{きょう}`) — compact, but it needs a parser, it makes the
  focus range fragile, and it puts structure in a string. Rejected.
- **Automatic furigana generation** from a morphological analyser — directly contradicts the
  requirement, and would be wrong exactly on the words worth studying.
