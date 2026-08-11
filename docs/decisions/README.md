# Architecture Decision Records

One file per decision, `NNNN-kebab-title.md`, numbers monotonic and never reused.

Write one when a choice had real alternatives and a future reader would otherwise ask _"why on
earth is it like this?"_. Don't write one for a decision with no alternative — that's just how the
thing works, and it belongs in `ARCHITECTURE.md`.

**ADRs are append-only.** To reverse a decision, add a new ADR containing `Supersedes: NNNN` and
change the old one's status to `Superseded by NNNN`. Never edit the reasoning of a past decision —
the argument that turned out to be wrong is the most valuable thing in the file.

## Shape

```markdown
# NNNN — Title

- **Status:** Accepted | Superseded by NNNN
- **Date:** YYYY-MM-DD

## Context — the forces, including the requirement that prompted it

## Decision — what we do, concretely

## Consequences — what this costs as well as what it buys

## Alternatives — what was rejected, and why
```

## Index

| #                                                | Decision                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| [0001](./0001-stack-and-repo-shape.md)           | Stack and repo shape — Hono + Drizzle + Zod + Vue, three workspaces     |
| [0002](./0002-furigana-as-mergeable-segments.md) | Furigana as per-character, mergeable segments; focus as a segment range |
| [0003](./0003-weighted-random-selection.md)      | Weighted random selection instead of SRS                                |
| [0004](./0004-self-grading-not-validation.md)    | The platform never validates an answer                                  |
| [0005](./0005-portability-contract.md)           | SQLite is an implementation detail — the portability contract           |
| [0006](./0006-typescript-version.md)             | Track TypeScript 5.9 while 7.x is latest                                |
| [0007](./0007-updated-at-by-trigger.md)          | `updated_at` is maintained by a trigger, applied idempotently            |
