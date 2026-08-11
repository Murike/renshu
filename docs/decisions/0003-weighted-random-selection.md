# 0003 — Weighted random selection instead of SRS

- **Status:** Accepted
- **Date:** 2026-08-09

## Context

The platform records, per card, how often it was seen and how it was graded. The obvious use of
that data is scheduling. The stated goal, though, was narrower: _"the richness of the system is
storing content any way I want, to be exercised in ways that I deemed harder or not well learned
before."_ The user wants to practise what was hard — not to be told what is due.

A spaced-repetition scheduler (SM-2, Leitner) optimises long-term retention with minimum
repetitions, at the cost of scheduler state per card, an interval algorithm to tune, and the
"nothing is due today" screen that ends a study session before it starts.

## Decision

Weighted random selection over all eligible cards. No due dates, no intervals, no card ever locked
out of a session.

```
unseen card → a fixed high weight
seen card   → (1 + 2·failRate + 1·partialRate) × (1 + min(daysSinceLastSeen, 30) / 10)
```

Rates are computed over a card's recent reviews. The formula lives as one pure function in
`@renshu/shared`, unit-tested for monotonicity: more failures ⇒ strictly heavier; longer since seen
⇒ strictly heavier.

## Consequences

- You can always study. Any filter that matches at least one card yields a session.
- Failure and recency raise frequency without ever making a card unavailable, which is what
  "practise what I deemed harder" actually asks for.
- Retention per repetition is lower than a tuned SRS. Accepted deliberately.
- `reviews` and `card_stats` carry everything an SRS would need, so adding a scheduler later is a
  new selection strategy, not a data migration.

## Alternatives

- **SM-2 / Leitner now** — better long-term efficiency, more moving parts, and an empty-state
  problem in v1. Deferred, not rejected forever.
- **Pure random** — trivial, but it discards the telemetry, which is most of the point.
