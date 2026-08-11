import { eligibleModes, type ExerciseMode, type ModeEligibility } from "@renshu/shared";
import { and, eq, inArray, isNotNull, isNull, notInArray, sql } from "drizzle-orm";
import type { Db } from "./client";
import { newId } from "./ids";
import { cards } from "./schema";

export type ReconcileResult = {
  created: readonly ExerciseMode[];
  revived: readonly ExerciseMode[];
  retired: readonly ExerciseMode[];
};

/**
 * Brings an entry's cards in line with the modes it can support.
 *
 * Cards are retired, never deleted — a deleted row would orphan its reviews, and history belongs to
 * the ledger. A mode that becomes eligible again reuses its existing card and picks up its past.
 * See the `exercise-engine` skill.
 */
export const reconcileCards = (
  db: Db,
  entryId: string,
  entry: ModeEligibility,
): ReconcileResult => {
  const wanted = eligibleModes(entry);
  const existing = db
    .select({ mode: cards.mode, retiredAt: cards.retiredAt })
    .from(cards)
    .where(eq(cards.entryId, entryId))
    .all();

  const existingModes = new Set(existing.map((card) => card.mode));
  const created = wanted.filter((mode) => !existingModes.has(mode));
  const revived = existing
    .filter((card) => card.retiredAt !== null && wanted.includes(card.mode))
    .map((card) => card.mode);

  if (created.length > 0) {
    db.insert(cards)
      .values(created.map((mode) => ({ id: newId(), entryId, mode })))
      .onConflictDoNothing()
      .run();
  }

  if (revived.length > 0) {
    db.update(cards)
      .set({ retiredAt: null })
      .where(and(eq(cards.entryId, entryId), inArray(cards.mode, [...revived])))
      .run();
  }

  const retired = existing
    .filter((card) => card.retiredAt === null && !wanted.includes(card.mode))
    .map((card) => card.mode);

  if (retired.length > 0) {
    db.update(cards)
      .set({ retiredAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` })
      .where(
        and(
          eq(cards.entryId, entryId),
          isNull(cards.retiredAt),
          wanted.length > 0 ? notInArray(cards.mode, [...wanted]) : undefined,
        ),
      )
      .run();
  }

  return { created, revived, retired };
};

export const activeCardsOf = (db: Db, entryId: string) =>
  db
    .select()
    .from(cards)
    .where(and(eq(cards.entryId, entryId), isNull(cards.retiredAt)))
    .all();

export const retiredCardsOf = (db: Db, entryId: string) =>
  db
    .select()
    .from(cards)
    .where(and(eq(cards.entryId, entryId), isNotNull(cards.retiredAt)))
    .all();
