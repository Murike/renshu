import {
  deriveContent,
  EntrySchema,
  focusProblem,
  type ContentWarning,
  type Entry,
  type EntryDraft,
  type EntryPatch,
  type ModeEligibility,
} from "@renshu/shared";
import { and, desc, eq, like, or, type SQL } from "drizzle-orm";
import type { Db } from "./client";
import { reconcileCards, type ReconcileResult } from "./cards";
import { newId } from "./ids";
import { entries } from "./schema";

type Row = typeof entries.$inferSelect;

/**
 * A stored row as an API entry.
 *
 * `segments` and `tags` are JSON text in the database, so the parsed values go through
 * `EntrySchema` rather than being cast — the row could have come from an import. A malformed row
 * throws rather than being silently coerced: corrupt content should be loud, and the alternative is
 * an entry that quietly loses its readings.
 */
export const toEntry = (row: Row): Entry =>
  EntrySchema.parse({
    id: row.id,
    kind: row.kind,
    script: row.script ?? null,
    sourceText: row.sourceText,
    segments: JSON.parse(row.segments),
    reading: row.reading,
    romaji: row.romaji,
    focus: { start: row.focusStart, end: row.focusEnd },
    focusText: row.focusText,
    focusAnswer: row.focusAnswer ?? null,
    translation: row.translation ?? null,
    focusTranslation: row.focusTranslation ?? null,
    tags: JSON.parse(row.tags),
    notes: row.notes ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

/** What an entry needs to be for `eligibleModes` to decide its cards. */
const eligibilityOf = (entry: Entry): ModeEligibility => ({
  kind: entry.kind,
  reading: entry.reading,
  translation: entry.translation,
  focusTranslation: entry.focusTranslation,
});

export type WrittenEntry = {
  entry: Entry;
  cards: ReconcileResult;
  warnings: readonly ContentWarning[];
};

export const createEntry = (db: Db, userId: string, draft: EntryDraft): WrittenEntry => {
  const derived = deriveContent(draft.segments, draft.focus);
  const id = newId();

  db.insert(entries)
    .values({
      id,
      userId,
      kind: "custom",
      sourceText: derived.sourceText,
      segments: JSON.stringify(draft.segments),
      reading: derived.reading,
      romaji: derived.romaji,
      focusStart: draft.focus.start,
      focusEnd: draft.focus.end,
      focusText: derived.focusText,
      focusAnswer: draft.focusAnswer,
      translation: draft.translation,
      focusTranslation: draft.focusTranslation,
      tags: JSON.stringify(draft.tags),
      notes: draft.notes ?? null,
    })
    .run();

  const entry = requireEntry(db, userId, id);

  return { entry, cards: reconcileCards(db, id, eligibilityOf(entry)), warnings: derived.warnings };
};

/**
 * Merges one patched field: absent (`undefined`) leaves the stored value, an explicit `null` clears
 * it. `??` will not do — it treats null as absent, which would make clearing a field impossible.
 */
const merged = <T>(incoming: T | null | undefined, stored: T | null): T | null =>
  incoming === undefined ? stored : incoming;

/**
 * Shallow merge, then recompute. Derived fields are never taken from the client, and the focus range
 * is re-checked against the merged segments — a patch that shortens the text can invalidate a focus
 * the client never mentioned.
 */
export const updateEntry = (
  db: Db,
  userId: string,
  id: string,
  patch: EntryPatch,
): WrittenEntry | { problem: string } => {
  const current = findEntry(db, userId, id);
  if (current === undefined) return { problem: "not_found" };

  const segments = patch.segments ?? current.segments;
  const focus = patch.focus ?? current.focus;

  const problem = focusProblem(segments, focus);
  if (problem !== null) return { problem };

  const derived = deriveContent(segments, focus);

  db.update(entries)
    .set({
      sourceText: derived.sourceText,
      segments: JSON.stringify(segments),
      reading: derived.reading,
      romaji: derived.romaji,
      focusStart: focus.start,
      focusEnd: focus.end,
      focusText: derived.focusText,
      focusAnswer: merged(patch.focusAnswer, current.focusAnswer),
      translation: merged(patch.translation, current.translation),
      focusTranslation: merged(patch.focusTranslation, current.focusTranslation),
      tags: JSON.stringify(patch.tags ?? current.tags),
      notes: merged(patch.notes, current.notes),
    })
    .where(and(eq(entries.id, id), eq(entries.userId, userId)))
    .run();

  const entry = requireEntry(db, userId, id);

  return { entry, cards: reconcileCards(db, id, eligibilityOf(entry)), warnings: derived.warnings };
};

export const findEntry = (db: Db, userId: string, id: string): Entry | undefined => {
  const row = db
    .select()
    .from(entries)
    .where(and(eq(entries.id, id), eq(entries.userId, userId)))
    .get();

  return row === undefined ? undefined : toEntry(row);
};

const requireEntry = (db: Db, userId: string, id: string): Entry => {
  const entry = findEntry(db, userId, id);
  if (entry === undefined) throw new Error(`entry ${id} vanished mid-write`);
  return entry;
};

export type EntryFilters = {
  kind?: "kana" | "custom";
  /** Matches the Japanese, the reading, the romaji, or either translation. */
  search?: string;
  tag?: string;
  limit: number;
  offset: number;
};

export const listEntries = (db: Db, userId: string, filters: EntryFilters): Entry[] => {
  const conditions: (SQL | undefined)[] = [eq(entries.userId, userId)];

  if (filters.kind !== undefined) conditions.push(eq(entries.kind, filters.kind));

  if (filters.search !== undefined && filters.search.length > 0) {
    const needle = `%${filters.search}%`;
    conditions.push(
      or(
        like(entries.sourceText, needle),
        like(entries.reading, needle),
        like(entries.romaji, needle),
        like(entries.translation, needle),
        like(entries.focusTranslation, needle),
      ),
    );
  }

  // Tags are a JSON array in one column; matching the quoted form avoids `"ka"` hitting `"kana"`.
  if (filters.tag !== undefined) {
    conditions.push(like(entries.tags, `%"${filters.tag}"%`));
  }

  return db
    .select()
    .from(entries)
    .where(and(...conditions))
    .orderBy(desc(entries.createdAt), desc(entries.id))
    .limit(filters.limit)
    .offset(filters.offset)
    .all()
    .map(toEntry);
};

export const countEntries = (db: Db, userId: string): number =>
  db.select().from(entries).where(eq(entries.userId, userId)).all().length;

/** Takes the entry's cards and their reviews with it — deliberate, unlike retiring a card. */
export const deleteEntry = (db: Db, userId: string, id: string): boolean => {
  const existing = findEntry(db, userId, id);
  if (existing === undefined) return false;

  db.delete(entries)
    .where(and(eq(entries.id, id), eq(entries.userId, userId)))
    .run();
  return true;
};
