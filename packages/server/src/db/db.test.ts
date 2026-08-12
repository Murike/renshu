import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deckKana, type Grade } from "@renshu/shared";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type Db } from "./client";
import { activeCardsOf, reconcileCards, retiredCardsOf } from "./cards";
import { exportDatabase } from "./export";
import { newId } from "./ids";
import { applyMigrations } from "./migrate";
import { holdsIrreplaceableContent, inspectForReset } from "./reset";
import { recomputeTally, recordReview, storedTally } from "./reviews";
import { cardStats, cards, entries, reviews } from "./schema";
import { kanaRomajiDisagreements, seed, seedKanaDeck } from "./seed";
import { ensureLocalUser, LOCAL_USER_ID } from "./users";

// A real SQLite file in a temp directory — faster than the mock we would otherwise write, and it
// tests what actually runs (see the `testing` skill).
let directory: string;
let db: Db;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "renshu-test-"));
  db = openDatabase(join(directory, "test.db"));
  applyMigrations(db);
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

const customEntry = (overrides: Partial<typeof entries.$inferInsert> = {}): string => {
  const id = newId();
  db.insert(entries)
    .values({
      id,
      userId: LOCAL_USER_ID,
      kind: "custom",
      sourceText: "今日は暑いです",
      segments: JSON.stringify([{ text: "今日", reading: "きょう" }, { text: "は" }]),
      reading: "きょうはあついです",
      romaji: "kyouhaatsuidesu",
      focusStart: 0,
      focusEnd: 1,
      focusText: "今日",
      focusAnswer: "きょう",
      translation: "It's hot today",
      focusTranslation: "today",
      ...overrides,
    })
    .run();
  return id;
};

describe("migrations", () => {
  it("enforces foreign keys, which SQLite leaves off by default", () => {
    expect(() =>
      db.insert(cards).values({ id: newId(), entryId: "nope", mode: "writing" }).run(),
    ).toThrow(/FOREIGN KEY/i);
  });

  it("rejects a grade outside the domain", () => {
    ensureLocalUser(db);
    const entryId = customEntry();
    reconcileCards(db, entryId, {
      kind: "custom",
      reading: "きょう",
      translation: "hot",
      focusTranslation: "today",
    });
    const card = activeCardsOf(db, entryId)[0];

    expect(() =>
      db
        .insert(reviews)
        .values({ id: newId(), cardId: card?.id ?? "", grade: "excellent" as Grade })
        .run(),
    ).toThrow(/CHECK/i);
  });

  it("rejects a focus range that is empty or inverted", () => {
    ensureLocalUser(db);

    expect(() => customEntry({ focusStart: 3, focusEnd: 3 })).toThrow(/CHECK/i);
  });
});

describe("timestamps", () => {
  beforeEach(() => ensureLocalUser(db));

  it("are written by the database in ISO-8601 UTC with milliseconds", () => {
    const id = customEntry();
    const row = db.select().from(entries).where(eq(entries.id, id)).get();

    expect(row?.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  // ADR 0007: a trigger, not application code. If a future migration recreates the table and drops
  // the trigger, this fails instead of silently leaving stale values.
  it("refresh updated_at on update without the caller setting it", async () => {
    const id = customEntry();
    const before = db.select().from(entries).where(eq(entries.id, id)).get()?.updatedAt;

    await new Promise((resolve) => setTimeout(resolve, 5));
    db.update(entries).set({ notes: "changed" }).where(eq(entries.id, id)).run();

    const after = db.select().from(entries).where(eq(entries.id, id)).get()?.updatedAt;
    expect(after).not.toBe(before);
    expect(Date.parse(after ?? "")).toBeGreaterThan(Date.parse(before ?? ""));
  });
});

describe("seeding", () => {
  it("creates one entry per kana per script, each with its romaji card", () => {
    const report = seed(db);
    const expected = deckKana().length * 2;

    expect(report.entriesCreated).toBe(expected);
    expect(report.cardsCreated).toBe(expected);
    expect(db.select().from(entries).all()).toHaveLength(expected);
    expect(db.select().from(cards).all()).toHaveLength(expected);
  });

  it("gives seeded kana only the romaji drill", () => {
    seed(db);
    const modes = new Set(
      db
        .select({ mode: cards.mode })
        .from(cards)
        .all()
        .map((c) => c.mode),
    );

    expect([...modes]).toEqual(["romaji_to_kana"]);
  });

  it("is idempotent", () => {
    const first = seed(db);
    const second = seed(db);

    expect(second.entriesCreated).toBe(0);
    expect(second.cardsCreated).toBe(0);
    expect(second.alreadyPresent).toBe(first.entriesCreated);
    expect(db.select().from(entries).all()).toHaveLength(first.entriesCreated);
  });

  it("adds only the new kana when the table grows", () => {
    seed(db);
    const hiragana = deckKana()[0]?.hiragana ?? "";
    db.delete(entries)
      .where(and(eq(entries.kind, "kana"), eq(entries.sourceText, hiragana)))
      .run();

    const report = seedKanaDeck(db);

    expect(report.entriesCreated).toBe(1);
    expect(report.cardsCreated).toBe(1);
  });

  it("stores a two-character kana as a single segment", () => {
    seed(db);
    const row = db.select().from(entries).where(eq(entries.sourceText, "きゃ")).get();

    expect(JSON.parse(row?.segments ?? "[]")).toEqual([{ text: "きゃ" }]);
    expect(row?.romaji).toBe("kya");
  });

  it("keeps the table's romaji in agreement with the converter", () => {
    expect(kanaRomajiDisagreements()).toEqual([]);
  });

  /**
   * The invariant the prompt depends on. A romaji alone does *not* identify a seeded card, because
   * every kana is seeded once per script — which is why the `romaji_to_kana` prompt carries the
   * script. If someone ever makes romaji unique by dropping one script, the second assertion fails
   * and forces the decision to be deliberate.
   */
  describe("prompt identity", () => {
    it("identifies a card by (script, romaji)", () => {
      seed(db);
      const rows = db
        .select({ script: entries.script, romaji: entries.romaji })
        .from(entries)
        .where(eq(entries.kind, "kana"))
        .all();

      const pairs = rows.map((row) => `${row.script}|${row.romaji}`);
      expect(new Set(pairs).size).toBe(rows.length);
    });

    it("cannot identify a card by romaji alone — every one is shared by two scripts", () => {
      seed(db);
      const romaji = db
        .select({ romaji: entries.romaji })
        .from(entries)
        .where(eq(entries.kind, "kana"))
        .all()
        .map((row) => row.romaji);

      expect(new Set(romaji).size).toBe(romaji.length / 2);
    });
  });
});

describe("card reconciliation", () => {
  beforeEach(() => ensureLocalUser(db));

  it("creates a card per eligible mode", () => {
    const entryId = customEntry();
    const result = reconcileCards(db, entryId, {
      kind: "custom",
      reading: "きょうはあついです",
      translation: "It's hot today",
      focusTranslation: "today",
    });

    expect(result.created).toEqual(["romaji_to_kana", "focus_meaning", "writing"]);
    expect(activeCardsOf(db, entryId)).toHaveLength(3);
  });

  it("retires the card of a mode that stopped being eligible, and keeps its reviews", () => {
    const entryId = customEntry();
    const eligible = {
      kind: "custom" as const,
      reading: "きょうはあついです",
      translation: "It's hot today",
      focusTranslation: "today",
    };
    reconcileCards(db, entryId, eligible);

    const focusCard = activeCardsOf(db, entryId).find((card) => card.mode === "focus_meaning");
    recordReview(db, focusCard?.id ?? "", "partial");

    const result = reconcileCards(db, entryId, { ...eligible, focusTranslation: null });

    expect(result.retired).toEqual(["focus_meaning"]);
    expect(activeCardsOf(db, entryId).map((card) => card.mode)).toEqual([
      "romaji_to_kana",
      "writing",
    ]);
    // The whole point of retiring rather than deleting.
    expect(retiredCardsOf(db, entryId)).toHaveLength(1);
    expect(recomputeTally(db, focusCard?.id ?? "").seenCount).toBe(1);
  });

  it("revives a retired card with its history intact when the mode returns", () => {
    const entryId = customEntry();
    const eligible = {
      kind: "custom" as const,
      reading: "きょうはあついです",
      translation: "It's hot today",
      focusTranslation: "today",
    };
    reconcileCards(db, entryId, eligible);
    const focusCard = activeCardsOf(db, entryId).find((card) => card.mode === "focus_meaning");
    recordReview(db, focusCard?.id ?? "", "fail");

    reconcileCards(db, entryId, { ...eligible, focusTranslation: null });
    const result = reconcileCards(db, entryId, eligible);

    expect(result.revived).toEqual(["focus_meaning"]);
    expect(result.created).toEqual([]);
    expect(activeCardsOf(db, entryId)).toHaveLength(3);
    // Same card row, so the past is still there.
    expect(activeCardsOf(db, entryId).find((c) => c.mode === "focus_meaning")?.id).toBe(
      focusCard?.id,
    );
    expect(storedTally(db, focusCard?.id ?? "").failCount).toBe(1);
  });

  it("is idempotent", () => {
    const entryId = customEntry();
    const eligible = {
      kind: "custom" as const,
      reading: "きょう",
      translation: "hot",
      focusTranslation: "today",
    };
    reconcileCards(db, entryId, eligible);
    const again = reconcileCards(db, entryId, eligible);

    expect(again).toEqual({ created: [], revived: [], retired: [] });
    expect(activeCardsOf(db, entryId)).toHaveLength(3);
  });

  it("takes the cards and the reviews with it when the entry is deleted", () => {
    const entryId = customEntry();
    reconcileCards(db, entryId, {
      kind: "custom",
      reading: "きょう",
      translation: "hot",
      focusTranslation: "today",
    });
    recordReview(db, activeCardsOf(db, entryId)[0]?.id ?? "", "success");

    db.delete(entries).where(eq(entries.id, entryId)).run();

    expect(db.select().from(cards).all()).toHaveLength(0);
    expect(db.select().from(reviews).all()).toHaveLength(0);
    expect(db.select().from(cardStats).all()).toHaveLength(0);
  });
});

describe("recording a review", () => {
  let cardId: string;

  beforeEach(() => {
    ensureLocalUser(db);
    const entryId = customEntry();
    reconcileCards(db, entryId, {
      kind: "custom",
      reading: "きょう",
      translation: "hot",
      focusTranslation: "today",
    });
    cardId = activeCardsOf(db, entryId)[0]?.id ?? "";
  });

  it("appends to the ledger and moves the aggregate together", () => {
    recordReview(db, cardId, "partial");

    expect(db.select().from(reviews).all()).toHaveLength(1);
    expect(storedTally(db, cardId)).toMatchObject({
      seenCount: 1,
      successCount: 0,
      partialCount: 1,
      failCount: 0,
      lastGrade: "partial",
    });
  });

  it("stamps the aggregate with the timestamp the database wrote for the review", () => {
    const recorded = recordReview(db, cardId, "success");

    expect(storedTally(db, cardId).lastSeenAt).toBe(recorded.reviewedAt);
  });

  it("accumulates across grades and remembers the most recent", () => {
    for (const grade of ["success", "fail", "fail", "partial"] as const) {
      recordReview(db, cardId, grade);
    }

    expect(storedTally(db, cardId)).toMatchObject({
      seenCount: 4,
      successCount: 1,
      partialCount: 1,
      failCount: 2,
      lastGrade: "partial",
    });
  });

  it("rolls back both writes if either fails", () => {
    expect(() => recordReview(db, "no-such-card", "success")).toThrow();

    expect(db.select().from(reviews).all()).toHaveLength(0);
    expect(db.select().from(cardStats).all()).toHaveLength(0);
  });

  // The invariant that makes the telemetry trustworthy: card_stats is only ever a cache.
  it("keeps card_stats exactly recomputable from reviews", () => {
    const grades: Grade[] = ["success", "partial", "fail", "success", "fail", "partial", "success"];
    for (const grade of grades) recordReview(db, cardId, grade);

    expect(storedTally(db, cardId)).toEqual(recomputeTally(db, cardId));
  });

  it("recomputes an empty tally for a card never reviewed", () => {
    expect(recomputeTally(db, cardId)).toEqual({
      seenCount: 0,
      successCount: 0,
      partialCount: 0,
      failCount: 0,
      lastSeenAt: null,
      lastGrade: null,
    });
  });
});

/**
 * `db:reset` wipes the file the whole application exists to hold. These pin the guard that decides
 * when it must refuse — the kana deck is reproducible from the table, a registered entry is not.
 */
describe("reset guard", () => {
  beforeEach(() => ensureLocalUser(db));

  it("sees nothing worth keeping in a freshly seeded database", () => {
    seed(db);
    const inspection = inspectForReset(db);

    expect(inspection).toEqual({ registeredEntries: 0, reviews: 0 });
    expect(holdsIrreplaceableContent(inspection)).toBe(false);
  });

  it("counts a registered entry as irreplaceable", () => {
    seed(db);
    customEntry();

    expect(inspectForReset(db).registeredEntries).toBe(1);
    expect(holdsIrreplaceableContent(inspectForReset(db))).toBe(true);
  });

  // Review history is irreplaceable even for a card whose entry came from the seed.
  it("counts review history as irreplaceable on its own", () => {
    seed(db);
    const card = db.select().from(cards).all()[0];
    recordReview(db, card?.id ?? "", "partial");

    const inspection = inspectForReset(db);
    expect(inspection).toMatchObject({ registeredEntries: 0, reviews: 1 });
    expect(holdsIrreplaceableContent(inspection)).toBe(true);
  });

  it("sees nothing worth keeping in an empty database", () => {
    expect(holdsIrreplaceableContent(inspectForReset(db))).toBe(false);
  });
});

describe("export", () => {
  it("writes one JSONL row per record, plus a derived schema and manifest", () => {
    seed(db);
    const entryCount = db.select().from(entries).all().length;
    const target = join(directory, "export");

    const manifests = exportDatabase(db, target);

    const entriesFile = readFileSync(join(target, "entries.jsonl"), "utf8");
    expect(entriesFile.trimEnd().split("\n")).toHaveLength(entryCount);
    expect(JSON.parse(entriesFile.split("\n")[0] ?? "{}")).toMatchObject({ kind: "kana" });

    expect(manifests.map((m) => m.table)).toEqual([
      "users",
      "entries",
      "cards",
      "reviews",
      "card_stats",
    ]);
    expect(manifests.find((m) => m.table === "entries")?.rowCount).toBe(entryCount);
  });

  it("describes the real columns, types and foreign keys", () => {
    seed(db);
    const manifests = exportDatabase(db, join(directory, "export"));
    const cardsManifest = manifests.find((manifest) => manifest.table === "cards");

    expect(cardsManifest?.columns.map((column) => column.name)).toEqual([
      "id",
      "entry_id",
      "mode",
      "retired_at",
      "created_at",
    ]);
    expect(cardsManifest?.columns.find((c) => c.name === "id")).toMatchObject({
      portableType: "TEXT",
      primaryKey: true,
      notNull: true,
    });
    expect(cardsManifest?.foreignKeys).toEqual(["(entry_id) -> entries(id)"]);
  });

  it("emits a schema with no SQLite-only syntax", () => {
    seed(db);
    exportDatabase(db, join(directory, "export"));
    const schemaSql = readFileSync(join(directory, "export", "schema.sql"), "utf8");

    expect(schemaSql).toContain("CREATE TABLE entries (");
    expect(schemaSql).toContain("id TEXT NOT NULL");
    expect(schemaSql).toContain("PRIMARY KEY (id)");
    expect(schemaSql).not.toMatch(/AUTOINCREMENT|strftime|`/);
  });

  it("writes an empty file rather than a stray newline for an empty table", () => {
    exportDatabase(db, join(directory, "export"));

    expect(readFileSync(join(directory, "export", "reviews.jsonl"), "utf8")).toBe("");
  });

  // The portability promise, proven rather than asserted: the export reloads into a fresh database
  // and every row survives, foreign keys and check constraints still enforced.
  it("round-trips every row into a second database", () => {
    seed(db);
    const entryId = customEntry();
    reconcileCards(db, entryId, {
      kind: "custom",
      reading: "きょうはあついです",
      translation: "It's hot today",
      focusTranslation: "today",
    });
    recordReview(db, activeCardsOf(db, entryId)[0]?.id ?? "", "partial");

    const target = join(directory, "export");
    const manifests = exportDatabase(db, target);

    const restored = openDatabase(join(directory, "restored.db"));
    applyMigrations(restored);
    const client = restored.$client;

    for (const manifest of manifests) {
      const lines = readFileSync(join(target, `${manifest.table}.jsonl`), "utf8")
        .split("\n")
        .filter((line) => line.length > 0);

      for (const line of lines) {
        const row: Record<string, unknown> = JSON.parse(line);
        const columns = Object.keys(row);
        client
          .prepare(
            `INSERT INTO "${manifest.table}" (${columns.map((c) => `"${c}"`).join(", ")})
             VALUES (${columns.map(() => "?").join(", ")})`,
          )
          .run(columns.map((column) => row[column]));
      }
    }

    for (const manifest of manifests) {
      const counted = client.prepare(`SELECT count(*) AS n FROM "${manifest.table}"`).get() as {
        n: number;
      };

      expect(counted.n, `row count for ${manifest.table}`).toBe(manifest.rowCount);
      expect(manifest.rowCount).toBeGreaterThan(0);
    }

    // And the reloaded aggregates still agree with the reloaded ledger.
    const restoredCardId = activeCardsOf(restored, entryId)[0]?.id ?? "";
    expect(storedTally(restored, restoredCardId)).toEqual(recomputeTally(restored, restoredCardId));
  });
});
