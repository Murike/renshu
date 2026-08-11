import { EXERCISE_MODES, type ExerciseMode } from "@renshu/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "./client";
import { cardStats, cards, entries } from "./schema";

export type ModeStats = {
  mode: ExerciseMode;
  cards: number;
  seen: number;
  reviews: number;
  successCount: number;
  partialCount: number;
  failCount: number;
};

export type Stats = {
  entries: { total: number; kana: number; custom: number };
  cards: { active: number; retired: number };
  reviews: { total: number; successCount: number; partialCount: number; failCount: number };
  /** Cards that exist but have never been reviewed. */
  unseen: number;
  byMode: readonly ModeStats[];
};

/**
 * Rollups for the stats page. Reads `card_stats`, which is a cache of `reviews` — if these ever look
 * wrong, `recomputeTally` is the authority (see the `database` skill).
 */
export const readStats = (db: Db, userId: string): Stats => {
  const rows = db
    .select({ card: cards, entry: entries, stats: cardStats })
    .from(cards)
    .innerJoin(entries, eq(cards.entryId, entries.id))
    .leftJoin(cardStats, eq(cardStats.cardId, cards.id))
    .where(eq(entries.userId, userId))
    .all();

  const allEntries = db
    .select({ kind: entries.kind })
    .from(entries)
    .where(eq(entries.userId, userId))
    .all();

  const byMode = EXERCISE_MODES.map((mode) => {
    const forMode = rows.filter((row) => row.card.mode === mode);
    const tallies = forMode.map((row) => row.stats);

    const sum = (pick: (stats: NonNullable<(typeof tallies)[number]>) => number) =>
      tallies.reduce((total, stats) => total + (stats === null ? 0 : pick(stats)), 0);

    return {
      mode,
      cards: forMode.length,
      seen: tallies.filter((stats) => stats !== null).length,
      reviews: sum((stats) => stats.seenCount),
      successCount: sum((stats) => stats.successCount),
      partialCount: sum((stats) => stats.partialCount),
      failCount: sum((stats) => stats.failCount),
    } satisfies ModeStats;
  });

  const activeCount = db
    .select({ id: cards.id })
    .from(cards)
    .innerJoin(entries, eq(cards.entryId, entries.id))
    .where(and(eq(entries.userId, userId), isNull(cards.retiredAt)))
    .all().length;

  return {
    entries: {
      total: allEntries.length,
      kana: allEntries.filter((entry) => entry.kind === "kana").length,
      custom: allEntries.filter((entry) => entry.kind === "custom").length,
    },
    cards: { active: activeCount, retired: rows.length - activeCount },
    reviews: {
      total: byMode.reduce((total, mode) => total + mode.reviews, 0),
      successCount: byMode.reduce((total, mode) => total + mode.successCount, 0),
      partialCount: byMode.reduce((total, mode) => total + mode.partialCount, 0),
      failCount: byMode.reduce((total, mode) => total + mode.failCount, 0),
    },
    unseen: rows.filter((row) => row.stats === null).length,
    byMode,
  };
};
