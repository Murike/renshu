# 練習 · Renshu

A personal Japanese practice platform. Two interfaces:

**Register** — paste a word or a sentence, put furigana on whatever needs it, pick the focus point
you actually want to learn, add the translations. Nothing is guessed for you; every symbol can
carry its own reading, and readings that span characters (今日 → きょう) are represented honestly.

**Exercise** — drill what you registered, plus a built-in deck of every kana and kana combination.
Three modes:

| You see             | You produce                                  |
| ------------------- | -------------------------------------------- |
| Romaji              | The kana                                     |
| A Japanese sentence | What the focus point means                   |
| The translation     | The whole Japanese sentence, written by hand |

**The platform never marks your answer.** You reveal, you judge — _success_, _partial_, or _fail_ —
and it remembers. What you fail comes back sooner and more often.

## Requirements

Node ≥ 22 (`better-sqlite3` builds a native module against it).

## Quickstart

```bash
npm install
npm run db:reset     # migrate + seed the kana deck (destructive: local data only)
npm run dev          # server + web
```

## Commands

| Command               | Purpose                                         |
| --------------------- | ----------------------------------------------- |
| `npm run dev`         | Server and web together                         |
| `npm run typecheck`   | Type-check every workspace                      |
| `npm run test`        | Run the test suite                              |
| `npm run db:generate` | Generate a migration after a schema change      |
| `npm run db:migrate`  | Apply pending migrations                        |
| `npm run db:seed`     | Seed the local user and the kana deck           |
| `npm run db:export`   | Export every table to JSONL + a portable schema |

## Your data

Everything lives in a local SQLite file under `data/`, which is gitignored — it is your content,
not the project's. `npm run db:export` gets it out in a form another database can read; the rules
that keep that true are the [portability contract](./ARCHITECTURE.md#portability-contract).

## Docs

|                                                          |                                          |
| -------------------------------------------------------- | ---------------------------------------- |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md)                   | How the system is built and why          |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md)                   | Setup, workflow, conventions             |
| [`docs/status.md`](./docs/status.md)                     | What exists right now, what's next       |
| [`docs/decisions/`](./docs/decisions/)                   | Decisions and their reasoning            |
| [`CLAUDE.md`](./CLAUDE.md)                               | Rules for AI agents working in this repo |
| [`.claude/docs/tracking.md`](./.claude/docs/tracking.md) | Where every kind of knowledge lives      |
