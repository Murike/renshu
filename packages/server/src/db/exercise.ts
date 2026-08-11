import {
  buildPrompt,
  cardWeight,
  sampleWeighted,
  type Entry,
  type ExerciseMode,
  type ExercisePrompt,
  type ReviewTally,
} from "@renshu/shared";
import { and, eq, inArray, isNull, like, type SQL } from "drizzle-orm";
import type { Db } from "./client";
import { toEntry } from "./entries";
import { cardStats, cards, entries } from "./schema";

export type ExerciseCard = {
  cardId: string;
  mode: ExerciseMode;
  /** What to show before the reveal. Never contains the answer — see `buildPrompt`. */
  prompt: ExercisePrompt;
  /** The reveal: everything about the entry, for the user to judge themselves against. */
  entry: Entry;
  tally: ReviewTally | null;
};

export type SessionFilters = {
  modes?: readonly ExerciseMode[];
  kind?: "kana" | "custom";
  tag?: string;
  size: number;
};

/**
 * Builds a practice session: filter in SQL, weight in TypeScript.
 *
 * The weighting lives in `@renshu/shared` so it is tunable and testable in one place, and this loads
 * the candidate set to apply it. Correct up to tens of thousands of cards; past that, push the
 * weighting into SQL and write an ADR (see the `exercise-engine` skill).
 */
export const buildSession = (
  db: Db,
  userId: string,
  filters: SessionFilters,
  now: Date = new Date(),
  random: () => number = Math.random,
): ExerciseCard[] => {
  const conditions: (SQL | undefined)[] = [
    eq(entries.userId, userId),
    // Retired cards keep their history but are not offered.
    isNull(cards.retiredAt),
  ];

  if (filters.modes !== undefined && filters.modes.length > 0) {
    conditions.push(inArray(cards.mode, [...filters.modes]));
  }
  if (filters.kind !== undefined) conditions.push(eq(entries.kind, filters.kind));
  if (filters.tag !== undefined) conditions.push(like(entries.tags, `%"${filters.tag}"%`));

  const rows = db
    .select({ card: cards, entry: entries, stats: cardStats })
    .from(cards)
    .innerJoin(entries, eq(cards.entryId, entries.id))
    .leftJoin(cardStats, eq(cardStats.cardId, cards.id))
    .where(and(...conditions))
    .all();

  const candidates = rows.flatMap((row) => {
    const entry = toEntry(row.entry);
    const prompt = buildPrompt(row.card.mode, entry);

    // An active card whose entry cannot supply a prompt would be a reconciliation bug; skip it
    // rather than serving a blank card.
    if (prompt === null) return [];

    const tally: ReviewTally | null =
      row.stats === null
        ? null
        : {
            successCount: row.stats.successCount,
            partialCount: row.stats.partialCount,
            failCount: row.stats.failCount,
            lastSeenAt: row.stats.lastSeenAt,
          };

    return [{ cardId: row.card.id, mode: row.card.mode, prompt, entry, tally }];
  });

  return sampleWeighted(candidates, (card) => cardWeight(card.tally, now), filters.size, random);
};

/** Confirms a card belongs to this user before its review is recorded. */
export const findCardForUser = (db: Db, userId: string, cardId: string) =>
  db
    .select({ card: cards, entry: entries })
    .from(cards)
    .innerJoin(entries, eq(cards.entryId, entries.id))
    .where(and(eq(cards.id, cardId), eq(entries.userId, userId)))
    .get();
