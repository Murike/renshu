# Specs

Non-trivial work starts with a spec. The spec is the source of truth for _intent_; the code is
derived from it. When they disagree, one of them is a bug — decide which, then fix that one.

```
specs/<feature-slug>/
  spec.md     what and why — the problem, the behaviour, the acceptance criteria
  plan.md     how — the approach, the files, the sequence
  tasks.md    the checklist, ticked as it goes
```

## When to write one

**Write one for:** a new interface or exercise mode, a schema change, anything that changes what
the user sees or how content is represented.

**Skip it for:** bug fixes, behaviour-preserving refactors, dependency bumps, copy changes.

If you're unsure, the tell is whether you'd struggle to explain the change in one sentence to
someone who wasn't in the conversation.

## Lifecycle

1. Write `spec.md` — behaviour and acceptance criteria, no implementation.
2. Write `plan.md` — approach and sequence, once the spec is agreed.
3. Work through `tasks.md`.
4. When shipped, mark the spec `Status: Shipped` and update
   [`docs/status.md`](../docs/status.md). Specs are kept, not deleted — the reasoning stays useful.

Decisions made _while_ writing a spec that have real alternatives get their own ADR in
`docs/decisions/`. The spec says what we're building; the ADR says why we chose this way over
another.

## Index

| Feature                                    | Status               |
| ------------------------------------------ | -------------------- |
| [`v1-foundation`](./v1-foundation/spec.md) | Shipped — 2026-08-11 |
