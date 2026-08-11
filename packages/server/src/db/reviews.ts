import type { Grade } from "@renshu/shared";
import { asc, eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import { newId } from "./ids";
import { cardStats, reviews } from "./schema";

export type RecordedReview = {
  id: string;
  reviewedAt: string;
};

export type Tally = {
  seenCount: number;
  successCount: number;
  partialCount: number;
  failCount: number;
  lastSeenAt: string | null;
  lastGrade: Grade | null;
};

const EMPTY_TALLY: Tally = {
  seenCount: 0,
  successCount: 0,
  partialCount: 0,
  failCount: 0,
  lastSeenAt: null,
  lastGrade: null,
};

const oneFor = (grade: Grade) => ({
  successCount: grade === "success" ? 1 : 0,
  partialCount: grade === "partial" ? 1 : 0,
  failCount: grade === "fail" ? 1 : 0,
});

/**
 * Appends to the ledger and moves the aggregate, in one transaction. Never one without the other —
 * `card_stats` is only ever a cache of `reviews`.
 *
 * `better-sqlite3` is synchronous, so the transaction has no await hazards.
 */
export const recordReview = (db: Db, cardId: string, grade: Grade): RecordedReview =>
  db.transaction((tx) => {
    const id = newId();
    tx.insert(reviews).values({ id, cardId, grade }).run();

    // Read the timestamp the database wrote, so the aggregate and the ledger agree exactly rather
    // than differing by however long the insert took.
    const stored = tx
      .select({ reviewedAt: reviews.reviewedAt })
      .from(reviews)
      .where(eq(reviews.id, id))
      .get();
    const reviewedAt = stored?.reviewedAt ?? new Date().toISOString();

    const increment = oneFor(grade);

    tx.insert(cardStats)
      .values({ cardId, seenCount: 1, ...increment, lastSeenAt: reviewedAt, lastGrade: grade })
      .onConflictDoUpdate({
        target: cardStats.cardId,
        set: {
          seenCount: sql`${cardStats.seenCount} + 1`,
          successCount: sql`${cardStats.successCount} + ${increment.successCount}`,
          partialCount: sql`${cardStats.partialCount} + ${increment.partialCount}`,
          failCount: sql`${cardStats.failCount} + ${increment.failCount}`,
          lastSeenAt: reviewedAt,
          lastGrade: grade,
        },
      })
      .run();

    return { id, reviewedAt };
  });

/**
 * Rebuilds a card's tally from the ledger alone. This is the definition of what `card_stats` means;
 * a test asserts the stored row always matches it.
 *
 * Tallies in TypeScript rather than SQL because it is obviously correct that way and this runs at
 * personal scale. If a card ever accumulates enough reviews for that to matter, aggregate in SQL.
 */
export const recomputeTally = (db: Db, cardId: string): Tally => {
  const ledger = db
    .select({ grade: reviews.grade, reviewedAt: reviews.reviewedAt })
    .from(reviews)
    .where(eq(reviews.cardId, cardId))
    .orderBy(asc(reviews.reviewedAt), asc(reviews.id))
    .all();

  if (ledger.length === 0) return EMPTY_TALLY;

  const last = ledger[ledger.length - 1];

  return {
    seenCount: ledger.length,
    successCount: ledger.filter((row) => row.grade === "success").length,
    partialCount: ledger.filter((row) => row.grade === "partial").length,
    failCount: ledger.filter((row) => row.grade === "fail").length,
    lastSeenAt: last?.reviewedAt ?? null,
    lastGrade: last?.grade ?? null,
  };
};

export const storedTally = (db: Db, cardId: string): Tally => {
  const row = db.select().from(cardStats).where(eq(cardStats.cardId, cardId)).get();
  if (row === undefined) return EMPTY_TALLY;

  return {
    seenCount: row.seenCount,
    successCount: row.successCount,
    partialCount: row.partialCount,
    failCount: row.failCount,
    lastSeenAt: row.lastSeenAt,
    lastGrade: row.lastGrade,
  };
};
