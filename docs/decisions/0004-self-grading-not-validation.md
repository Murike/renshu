# 0004 — The platform never validates an answer

- **Status:** Accepted
- **Date:** 2026-08-09

## Context

From the requirements: _"The platform itself won't validate if you succeeded or not; the user just
marks among three options whether the exercise was successful, partial or a total failure in
recovering what the information was or how to write it down."_

This reads like a missing feature. It is not — it is the design. Two of the three exercise modes
cannot be machine-checked in any useful way: "translate the focus point" has many correct answers,
and "write the sentence by hand on paper" produces no digital artifact at all. Even the checkable
mode (romaji → kana) would reduce a rich outcome to a boolean, and would fail the case the user
cares most about: _I got the shape but not the reading_, which is exactly what **partial** records.

## Decision

There is no comparison, no fuzzy matching, no scoring. The exercise loop is: prompt → the user
answers in their head or on paper → **reveal** → the user grades **success / partial / fail**.

This is a product invariant. It is documented in `CLAUDE.md` under "the product invariant" because
it is the single most likely thing for a future contributor — human or AI — to "fix".

## Consequences

- Grades are honest self-assessment, so the telemetry measures recall rather than typing accuracy.
- Three grades, not two, because _partial_ is the most informative state in language learning and
  it is what makes the selection weighting (ADR 0003) meaningfully graded rather than binary.
- Handwriting practice is a first-class mode despite the app never seeing the handwriting.
- The user can lie to themselves. That is their business; the data is theirs.

## Alternatives

- **Auto-check the romaji → kana mode only** — technically easy, but it makes one mode behave
  differently from the other two, and it converts a three-state grade into a boolean for that mode.
  Rejected for consistency.
- **Handwriting capture and comparison** — out of scope; the review record is shaped so a drawing
  could be attached later without a schema change, but nothing would grade it.
