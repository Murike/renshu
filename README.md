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
npm run db:reset     # migrate + seed the kana deck (see "Your data" before re-running this later)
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

Everything lives in a local SQLite file under `data/`, which is gitignored — it is your content, not
the project's. That also means there is no copy but the ones you make.

```bash
npm run db:backup     # a complete snapshot; safe to run with the server up
npm run db:restore    # put the newest snapshot back; stop the server first
```

Snapshots land in `backups/` (also gitignored) and **nothing is ever pruned automatically**. Restore
takes the newest by default; `BACKUP_FILE=backups/renshu-….db npm run db:restore` picks another, and
a restore snapshots whatever it replaces first, so it is reversible too.

Do **not** back up by copying `data/renshu.db` yourself. The database runs in WAL mode, so recent
writes can still be sitting in `renshu.db-wal` — a copy of the main file alone can silently miss
everything you added recently. `db:backup` uses `VACUUM INTO`, which reads both together.

`npm run db:reset` rebuilds the kana deck from scratch and **refuses** once you have registered
anything of your own, because the deck can be regenerated and your sentences cannot. If you really
mean it, `RENSHU_FORCE_RESET=1 npm run db:reset` exports a copy first and tells you where.

`npm run db:export` is different and complementary: JSONL plus a portable schema, for getting your
data out of SQLite altogether. The rules that keep that possible are the
[portability contract](./ARCHITECTURE.md#portability-contract). There is no import command yet, so
use `db:backup`/`db:restore` for round trips.

## Docs

|                                                          |                                          |
| -------------------------------------------------------- | ---------------------------------------- |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md)                   | How the system is built and why          |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md)                   | Setup, workflow, conventions             |
| [`docs/status.md`](./docs/status.md)                     | What exists right now, what's next       |
| [`docs/decisions/`](./docs/decisions/)                   | Decisions and their reasoning            |
| [`CLAUDE.md`](./CLAUDE.md)                               | Rules for AI agents working in this repo |
| [`.claude/docs/tracking.md`](./.claude/docs/tracking.md) | Where every kind of knowledge lives      |
