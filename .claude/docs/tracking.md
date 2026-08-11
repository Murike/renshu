# Where everything is tracked

This file is the **map**. Every kind of knowledge in this project has exactly one home. If you
learn something worth keeping, it goes in the row that matches — not in a code comment, not in a
chat message, not in a new top-level file.

Read this before doing anything else in a session. `CLAUDE.md` links here first for that reason.

## The map

| Knowledge                                                     | Home                                                                       | Written/updated when                                           |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| What exists today, what's next, what changed last session     | [`docs/status.md`](../../docs/status.md)                                   | **End of every session, without exception**                    |
| System design, data model, request flow, portability contract | [`ARCHITECTURE.md`](../../ARCHITECTURE.md)                                 | Schema, API surface, or data flow changes                      |
| A decision with real alternatives, and why we picked one      | [`docs/decisions/NNNN-*.md`](../../docs/decisions/)                        | Any non-obvious choice; never rewrite an old one, supersede it |
| Intent and acceptance criteria _before_ code                  | [`specs/<feature>/`](../../specs/)                                         | Before any non-trivial feature                                 |
| A pattern an agent must repeat correctly                      | [`.claude/skills/<name>/SKILL.md`](../skills/)                             | A pattern recurs, or after a human correction                  |
| Rules of engagement for an LLM working here                   | [`CLAUDE.md`](../../CLAUDE.md)                                             | The rules themselves change                                    |
| Human setup, commands, conventions                            | [`README.md`](../../README.md), [`CONTRIBUTING.md`](../../CONTRIBUTING.md) | Tooling or workflow changes                                    |
| Half-formed thinking, session scratch                         | `.claude/plans/` (gitignored)                                              | Freely — nothing here is authoritative                         |

## Which one is it? — a decision procedure

Ask, in order:

1. **Does it change what someone would build next?** → `docs/status.md`.
2. **Would a future reader ask "why on earth is it like this?"** → an ADR in `docs/decisions/`.
3. **Would an agent get it wrong without being told?** → a skill in `.claude/skills/`.
4. **Does it describe how the system is put together?** → `ARCHITECTURE.md`.
5. **Is it about work not yet done?** → a spec in `specs/`.
6. **None of the above?** → it probably belongs in code, as a name or a `why` comment.

Never duplicate across two homes. Cross-link instead — the linked file stays the source of truth.

## Rules that keep this from rotting

- **`docs/status.md` is updated at the end of every session.** It is the entry point for the next
  agent or the same human three weeks later. A session that changed code and did not touch
  `status.md` is not finished.
- **ADRs are append-only.** To reverse a decision, write a new ADR that says
  `Supersedes: 0003` and edit the old one's status line to `Superseded by 0009`. Never rewrite
  history — the reasoning that was wrong is the most useful part.
- **Skills are for the recurring, not the one-off.** One-off context goes in the ADR or the code
  comment. If you find yourself re-explaining the same rule to an agent, that is the signal to
  write a skill.
- **Docs reference files, they don't copy code.** Point at
  `packages/shared/src/kana/table.ts`, don't paste it. Copied code goes stale silently; a path
  that no longer exists fails loudly.
- **No version numbers, no exhaustive file listings, no method signatures in prose.** They rot
  fastest. Describe the principle and name the file that implements it.

## Numbering and naming

- ADRs: `docs/decisions/NNNN-kebab-title.md`, four digits, monotonic, never reused.
- Specs: `specs/<feature-slug>/spec.md` (what and why), `plan.md` (how), `tasks.md` (checklist).
- Skills: `.claude/skills/<kebab-name>/SKILL.md` with YAML frontmatter (`name`, `description`)
  so the runtime can decide when to load it.
