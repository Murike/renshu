import { ENTRY_KINDS, EXERCISE_MODES, GRADES, SCRIPTS } from "@renshu/shared";
import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Every column here obeys the portability contract (ADR 0005): TEXT UUIDv7 keys, ISO-8601 UTC
 * timestamps defaulted by the database, INTEGER 0/1 booleans, JSON as TEXT with a Zod schema
 * owning the shape, and `user_id` on everything the user owns. See the `database` skill.
 */

/** Written by the database so no row can carry a client's clock or timezone. */
const nowUtc = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const timestamp = (name: string) => text(name).notNull().default(nowUtc);

/**
 * A CHECK pinning a column to one of the domain's literal unions. Drizzle's `enum` option is
 * types-only, so without this a hand-written INSERT or a bad import could store anything. The
 * values come from `@renshu/shared` const arrays, so the DB constraint and the TypeScript union
 * cannot drift.
 */
const oneOf = (column: string, values: readonly string[], { nullable = false } = {}) => {
  const list = values.map((value) => `'${value}'`).join(", ");
  return sql.raw(`${nullable ? `"${column}" IS NULL OR ` : ""}"${column}" IN (${list})`);
};

const createdAt = () => timestamp("created_at");

/**
 * `updated_at` is maintained by a trigger added to the migration, not by application code — see
 * ADR 0007. A repo function that forgot to set it would silently leave a stale value.
 */
const updatedAt = () => timestamp("updated_at");

export const users = sqliteTable("users", {
  /**
   * v1 seeds a single row with the sentinel id `local` — the one deliberate exception to the
   * UUIDv7 rule, because `getCurrentUser()` has to resolve it without a lookup key. When OAuth
   * lands, this row gains a real email and the sentinel becomes an ordinary id to remap.
   */
  id: text("id").primaryKey(),
  email: text("email"),
  displayName: text("display_name").notNull(),
  createdAt: createdAt(),
});

export const entries = sqliteTable(
  "entries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ENTRY_KINDS }).notNull(),

    /** Always exactly the segments joined — derived, never accepted from a client. */
    sourceText: text("source_text").notNull(),
    /** JSON `[{text, reading?}]`; the shape belongs to `SegmentsSchema` in @renshu/shared. */
    segments: text("segments").notNull(),
    reading: text("reading").notNull(),
    romaji: text("romaji").notNull(),

    /** Half-open range of segment indices — never character offsets (ADR 0002). */
    focusStart: integer("focus_start").notNull(),
    focusEnd: integer("focus_end").notNull(),
    /** Denormalised from the range for display and search. */
    focusText: text("focus_text").notNull(),

    /**
     * Required of registered content by the API, nullable here because seeded kana have no
     * translation and nothing to state as a target answer.
     */
    focusAnswer: text("focus_answer"),
    translation: text("translation"),
    focusTranslation: text("focus_translation"),

    /** Set only on seeded kana, saying which script the row drills. */
    script: text("script", { enum: SCRIPTS }),
    /** JSON array of strings. */
    tags: text("tags").notNull().default("[]"),
    notes: text("notes"),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("entries_user_kind_idx").on(table.userId, table.kind),
    // Lets the seed find the kana it has already inserted without a dialect-specific partial index.
    index("entries_kana_idx").on(table.userId, table.kind, table.script, table.sourceText),
    check("entries_focus_range", sql`${table.focusEnd} > ${table.focusStart}`),
    check("entries_kind", oneOf("kind", ENTRY_KINDS)),
    check("entries_script", oneOf("script", SCRIPTS, { nullable: true })),
  ],
);

export const cards = sqliteTable(
  "cards",
  {
    id: text("id").primaryKey(),
    entryId: text("entry_id")
      .notNull()
      .references(() => entries.id, { onDelete: "cascade" }),
    mode: text("mode", { enum: EXERCISE_MODES }).notNull(),
    /**
     * Set when the entry stops supporting this mode. Retired cards are not offered but keep their
     * reviews, and are un-retired if the mode becomes eligible again — see the `exercise-engine`
     * skill for why this is retirement rather than deletion.
     */
    retiredAt: text("retired_at"),
    createdAt: createdAt(),
  },
  (table) => [
    // A retired card still occupies its slot, so re-eligibility is an update, not an insert.
    uniqueIndex("cards_entry_mode_uq").on(table.entryId, table.mode),
    index("cards_active_idx").on(table.retiredAt),
    check("cards_mode", oneOf("mode", EXERCISE_MODES)),
  ],
);

/**
 * The ledger. Append-only: never updated, never deleted. Every aggregate in `card_stats` must be
 * recomputable from this table alone, and a test asserts it.
 */
export const reviews = sqliteTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    grade: text("grade", { enum: GRADES }).notNull(),
    reviewedAt: timestamp("reviewed_at"),
  },
  (table) => [
    index("reviews_card_idx").on(table.cardId, table.reviewedAt),
    check("reviews_grade", oneOf("grade", GRADES)),
  ],
);

/** A cache of `reviews`, upserted in the same transaction as the review it summarises. */
export const cardStats = sqliteTable(
  "card_stats",
  {
    cardId: text("card_id")
      .primaryKey()
      .references(() => cards.id, { onDelete: "cascade" }),
    /** Always the sum of the three grade counts; kept so selection needs no arithmetic. */
    seenCount: integer("seen_count").notNull().default(0),
    successCount: integer("success_count").notNull().default(0),
    partialCount: integer("partial_count").notNull().default(0),
    failCount: integer("fail_count").notNull().default(0),
    lastSeenAt: text("last_seen_at"),
    lastGrade: text("last_grade", { enum: GRADES }),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      "card_stats_seen_total",
      sql`${table.seenCount} = ${table.successCount} + ${table.partialCount} + ${table.failCount}`,
    ),
    check("card_stats_last_grade", oneOf("last_grade", GRADES, { nullable: true })),
  ],
);

/** Tables whose `updated_at` is maintained by a trigger — see `TIMESTAMP_TRIGGERS` and ADR 0007. */
export const TABLES_WITH_UPDATED_AT = ["entries", "card_stats"] as const;

export const schema = { users, entries, cards, reviews, cardStats };

/** Every table, in dependency order — used by the export and by the reset. */
export const ALL_TABLES = [users, entries, cards, reviews, cardStats] as const;
