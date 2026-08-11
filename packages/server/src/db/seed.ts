import { deckKana, kanaToRomaji, SCRIPTS, type Script } from "@renshu/shared";
import { and, eq } from "drizzle-orm";
import { databasePath, openDatabase, type Db } from "./client";
import { reconcileCards } from "./cards";
import { newId } from "./ids";
import { applyMigrations } from "./migrate";
import { entries } from "./schema";
import { ensureLocalUser, LOCAL_USER_ID } from "./users";

export type SeedReport = {
  entriesCreated: number;
  cardsCreated: number;
  alreadyPresent: number;
};

/**
 * Seeds the built-in kana deck from `deckKana()`, so the deck and the romaji converter can never
 * disagree — adding a row to the kana table is all it takes to add a card here.
 *
 * Idempotent by comparing (script, source text) against what is already stored, rather than by a
 * dialect-specific partial unique index. Running it again after the table grows adds only the new
 * kana.
 */
export const seedKanaDeck = (db: Db, userId: string = LOCAL_USER_ID): SeedReport => {
  const existing = new Set(
    db
      .select({ script: entries.script, sourceText: entries.sourceText })
      .from(entries)
      .where(and(eq(entries.userId, userId), eq(entries.kind, "kana")))
      .all()
      .map((row) => `${row.script}|${row.sourceText}`),
  );

  const report: SeedReport = { entriesCreated: 0, cardsCreated: 0, alreadyPresent: 0 };

  for (const kana of deckKana()) {
    for (const script of SCRIPTS) {
      const text = script === "hiragana" ? kana.hiragana : kana.katakana;

      if (existing.has(`${script}|${text}`)) {
        report.alreadyPresent += 1;
        continue;
      }

      const id = newId();
      db.insert(entries)
        .values({
          id,
          userId,
          kind: "kana",
          script: script satisfies Script,
          sourceText: text,
          // A kana is one unit even when it is two characters (きゃ), so it is a single segment.
          segments: JSON.stringify([{ text }]),
          reading: text,
          romaji: kana.romaji,
          focusStart: 0,
          focusEnd: 1,
          focusText: text,
          tags: JSON.stringify(["kana", kana.group]),
        })
        .run();

      report.entriesCreated += 1;

      const { created } = reconcileCards(db, id, {
        kind: "kana",
        reading: text,
        translation: null,
        focusTranslation: null,
      });
      report.cardsCreated += created.length;
    }
  }

  // Heal any entry left without its card by an interrupted run.
  for (const entry of db
    .select({ id: entries.id, reading: entries.reading })
    .from(entries)
    .where(and(eq(entries.userId, userId), eq(entries.kind, "kana")))
    .all()) {
    const { created } = reconcileCards(db, entry.id, {
      kind: "kana",
      reading: entry.reading,
      translation: null,
      focusTranslation: null,
    });
    report.cardsCreated += created.length;
  }

  return report;
};

/** The kana table's romaji must agree with the converter, since both come from the same rows. */
export const kanaRomajiDisagreements = (): readonly string[] =>
  deckKana()
    .filter((kana) => kanaToRomaji(kana.hiragana) !== kana.romaji)
    .map(
      (kana) => `${kana.hiragana} is ${kana.romaji} but converts to ${kanaToRomaji(kana.hiragana)}`,
    );

export const seed = (db: Db): SeedReport => {
  ensureLocalUser(db);
  return seedKanaDeck(db);
};

if (import.meta.filename === process.argv[1]) {
  const path = databasePath();
  const db = openDatabase(path);
  applyMigrations(db);

  const report = seed(db);
  console.log(
    `seeded ${path}: ${report.entriesCreated} entries, ${report.cardsCreated} cards` +
      (report.alreadyPresent > 0 ? `, ${report.alreadyPresent} already present` : ""),
  );
}
