import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Entry, ExerciseMode, Grade } from "@renshu/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { openDatabase, type Db } from "../db/client";
import { applyMigrations } from "../db/migrate";
import { seed } from "../db/seed";

let directory: string;
let db: Db;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "renshu-api-"));
  db = openDatabase(join(directory, "test.db"));
  applyMigrations(db);
  app = createApp(db);
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

const draft = {
  segments: [
    { text: "今日", reading: "きょう" },
    { text: "は" },
    { text: "暑", reading: "あつ" },
    { text: "い" },
    { text: "で" },
    { text: "す" },
  ],
  focus: { start: 2, end: 4 },
  focusAnswer: "あつい",
  translation: "It's hot today",
  focusTranslation: "hot",
};

const post = (path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const patch = (path: string, body: unknown) =>
  app.request(path, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const createDraft = async (overrides: Record<string, unknown> = {}) => {
  const response = await post("/api/entries", { ...draft, ...overrides });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { entry: Entry; cards: { created: ExerciseMode[] } };
  return body;
};

describe("GET /api/health", () => {
  it("reports ok", async () => {
    const response = await app.request("/api/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("POST /api/entries/preview", () => {
  it("derives the reading, romaji and focus text without persisting", async () => {
    const response = await post("/api/entries/preview", {
      segments: draft.segments,
      focus: draft.focus,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      preview: {
        sourceText: "今日は暑いです",
        reading: "きょうはあついです",
        romaji: "kyouhaatsuidesu",
        focusText: "暑い",
        warnings: [],
      },
    });
    expect(
      db
        .select()
        .from(await import("../db/schema").then((m) => m.entries))
        .all(),
    ).toEqual([]);
  });

  it("warns about a kanji left without a reading rather than refusing", async () => {
    const response = await post("/api/entries/preview", {
      segments: [{ text: "今" }, { text: "日" }],
      focus: { start: 0, end: 2 },
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { preview: { warnings: unknown[] } };
    expect(body.preview.warnings).toEqual([
      { code: "unread_characters", characters: ["今", "日"] },
    ]);
  });

  it("rejects an empty segment list with issues", async () => {
    const response = await post("/api/entries/preview", {
      segments: [],
      focus: { start: 0, end: 1 },
    });
    const body = (await response.json()) as { error: { code: string; issues: unknown[] } };

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.issues.length).toBeGreaterThan(0);
  });
});

describe("POST /api/entries", () => {
  it("stores derived fields the client never sent, and creates all three cards", async () => {
    const body = await createDraft();

    expect(body.entry).toMatchObject({
      kind: "custom",
      sourceText: "今日は暑いです",
      reading: "きょうはあついです",
      romaji: "kyouhaatsuidesu",
      focusText: "暑い",
      tags: [],
    });
    expect(body.cards.created).toEqual(["romaji_to_kana", "focus_meaning", "writing"]);
  });

  it("ignores derived fields a client tries to supply", async () => {
    const body = await createDraft({ romaji: "nonsense", sourceText: "wrong" });

    expect(body.entry.romaji).toBe("kyouhaatsuidesu");
    expect(body.entry.sourceText).toBe("今日は暑いです");
  });

  it.each(["focusAnswer", "translation", "focusTranslation"])("requires %s", async (field) => {
    const { [field]: _omitted, ...rest } = draft as Record<string, unknown>;
    const response = await post("/api/entries", rest);

    expect(response.status).toBe(400);
  });

  it("rejects a focus range past the end of the text, pointing at the focus", async () => {
    const response = await post("/api/entries", { ...draft, focus: { start: 0, end: 99 } });
    const body = (await response.json()) as { error: { issues: { path: string[] }[] } };

    expect(response.status).toBe(400);
    expect(body.error.issues[0]?.path).toEqual(["focus"]);
  });
});

describe("GET /api/entries", () => {
  it("lists newest first and filters by kind", async () => {
    seed(db);
    await createDraft();

    const all = (await (await app.request("/api/entries?limit=5")).json()) as { entries: Entry[] };
    expect(all.entries[0]?.kind).toBe("custom");

    const kana = (await (await app.request("/api/entries?kind=kana&limit=3")).json()) as {
      entries: Entry[];
    };
    expect(kana.entries).toHaveLength(3);
    expect(kana.entries.every((entry) => entry.kind === "kana")).toBe(true);
  });

  it("searches the Japanese, the reading and the translation", async () => {
    await createDraft();

    // The Japanese, its reading, the translation, and the romaji all reach the same entry.
    const queries = ["暑い", "あつい", "hot", "kyou"];
    const results = await Promise.all(
      queries.map(async (query) => {
        const response = await app.request(`/api/entries?search=${encodeURIComponent(query)}`);
        return (await response.json()) as { entries: Entry[] };
      }),
    );

    for (const [index, result] of results.entries()) {
      expect(result.entries, `search=${queries[index]}`).toHaveLength(1);
    }
  });

  it("filters by tag without matching a prefix of a longer tag", async () => {
    seed(db);
    await createDraft({ tags: ["ka"] });

    const ka = (await (await app.request("/api/entries?tag=ka")).json()) as { entries: Entry[] };
    expect(ka.entries).toHaveLength(1);
    expect(ka.entries[0]?.kind).toBe("custom");
  });

  it("rejects a limit outside the allowed range", async () => {
    expect((await app.request("/api/entries?limit=0")).status).toBe(400);
    expect((await app.request("/api/entries?limit=9999")).status).toBe(400);
  });
});

describe("GET /api/entries/:id", () => {
  it("returns the entry", async () => {
    const created = await createDraft();
    const response = await app.request(`/api/entries/${created.entry.id}`);

    expect(response.status).toBe(200);
    expect(((await response.json()) as { entry: Entry }).entry.id).toBe(created.entry.id);
  });

  it("404s for an unknown id", async () => {
    const response = await app.request("/api/entries/nope");
    const body = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("not_found");
  });
});

describe("PATCH /api/entries/:id", () => {
  it("shallow-merges and leaves untouched fields alone", async () => {
    const created = await createDraft();
    const response = await patch(`/api/entries/${created.entry.id}`, { notes: "from a game" });
    const body = (await response.json()) as { entry: Entry };

    expect(response.status).toBe(200);
    expect(body.entry.notes).toBe("from a game");
    expect(body.entry.translation).toBe("It's hot today");
    expect(body.entry.reading).toBe("きょうはあついです");
  });

  it("preserves tags when the patch does not mention them", async () => {
    const created = await createDraft({ tags: ["games", "weather"] });
    const body = (await (
      await patch(`/api/entries/${created.entry.id}`, { notes: "x" })
    ).json()) as { entry: Entry };

    expect(body.entry.tags).toEqual(["games", "weather"]);
  });

  // An absent key means unchanged; an explicit null clears. `??` would conflate the two and make
  // clearing impossible — see EntryPatchSchema.
  it("clears a field given an explicit null", async () => {
    const created = await createDraft();
    const body = (await (
      await patch(`/api/entries/${created.entry.id}`, { focusTranslation: null })
    ).json()) as { entry: Entry };

    expect(body.entry.focusTranslation).toBeNull();
    expect(body.entry.translation).toBe("It's hot today");
  });

  it("refuses to clear a field by sending an empty string", async () => {
    const created = await createDraft();

    expect((await patch(`/api/entries/${created.entry.id}`, { focusTranslation: "" })).status).toBe(
      400,
    );
  });

  it("recomputes the derived fields when the segments change", async () => {
    const created = await createDraft();
    const response = await patch(`/api/entries/${created.entry.id}`, {
      segments: [{ text: "寒", reading: "さむ" }, { text: "い" }],
      focus: { start: 0, end: 2 },
    });
    const body = (await response.json()) as { entry: Entry };

    expect(body.entry.sourceText).toBe("寒い");
    expect(body.entry.reading).toBe("さむい");
    expect(body.entry.romaji).toBe("samui");
    expect(body.entry.focusText).toBe("寒い");
  });

  it("rejects a patch that shortens the text under the existing focus", async () => {
    const created = await createDraft();
    const response = await patch(`/api/entries/${created.entry.id}`, {
      segments: [{ text: "あ" }],
    });
    const body = (await response.json()) as { error: { code: string; message: string } };

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("invalid_focus");
    expect(body.error.message).toMatch(/past the end/);
  });

  it("retires the card of a mode it removes and revives it when it returns", async () => {
    const created = await createDraft();

    const removed = (await (
      await patch(`/api/entries/${created.entry.id}`, { focusTranslation: null })
    ).json()) as { cards: { retired: ExerciseMode[] } };
    expect(removed.cards.retired).toEqual(["focus_meaning"]);

    const restored = (await (
      await patch(`/api/entries/${created.entry.id}`, { focusTranslation: "hot" })
    ).json()) as { cards: { revived: ExerciseMode[]; created: ExerciseMode[] } };
    expect(restored.cards.revived).toEqual(["focus_meaning"]);
    expect(restored.cards.created).toEqual([]);
  });

  it("404s for an unknown id", async () => {
    expect((await patch("/api/entries/nope", { notes: "x" })).status).toBe(404);
  });

  it("still validates the fields it is given", async () => {
    const created = await createDraft();

    expect((await patch(`/api/entries/${created.entry.id}`, { translation: "" })).status).toBe(400);
  });
});

describe("DELETE /api/entries/:id", () => {
  it("removes the entry and 404s afterwards", async () => {
    const created = await createDraft();

    const response = await app.request(`/api/entries/${created.entry.id}`, { method: "DELETE" });
    expect(response.status).toBe(204);
    expect((await app.request(`/api/entries/${created.entry.id}`)).status).toBe(404);
  });

  it("404s for an unknown id", async () => {
    expect((await app.request("/api/entries/nope", { method: "DELETE" })).status).toBe(404);
  });
});

describe("GET /api/exercise/session", () => {
  type SessionBody = {
    session: {
      cards: {
        cardId: string;
        mode: ExerciseMode;
        prompt: Record<string, unknown>;
        entry: Entry;
      }[];
    };
  };

  const session = async (query = "") =>
    (await (await app.request(`/api/exercise/session${query}`)).json()) as SessionBody;

  it("returns a batch of distinct cards", async () => {
    seed(db);
    const body = await session("?size=10");

    expect(body.session.cards).toHaveLength(10);
    expect(new Set(body.session.cards.map((card) => card.cardId)).size).toBe(10);
  });

  it("filters by mode", async () => {
    seed(db);
    await createDraft();
    const body = await session("?modes=writing&size=20");

    expect(body.session.cards.length).toBeGreaterThan(0);
    expect(body.session.cards.every((card) => card.mode === "writing")).toBe(true);
  });

  it("filters by kind", async () => {
    seed(db);
    await createDraft();
    const body = await session("?kind=custom&size=20");

    expect(body.session.cards.every((card) => card.entry.kind === "custom")).toBe(true);
  });

  // The answer-leak guard, enforced at the boundary the client actually consumes.
  it("never puts the answer in the prompt", async () => {
    await createDraft();
    const body = await session("?size=10");

    const focusMeaning = body.session.cards.find((card) => card.mode === "focus_meaning");
    expect(JSON.stringify(focusMeaning?.prompt)).not.toContain("hot");
    // Reading the focus is the exercise, so its furigana is stripped.
    expect(JSON.stringify(focusMeaning?.prompt)).not.toContain("あつ");

    const writing = body.session.cards.find((card) => card.mode === "writing");
    expect(writing?.prompt).toEqual({ mode: "writing", translation: "It's hot today" });

    const romaji = body.session.cards.find((card) => card.mode === "romaji_to_kana");
    expect(romaji?.prompt).toEqual({
      mode: "romaji_to_kana",
      romaji: "kyouhaatsuidesu",
      // Registered content pins no script: the reading is the user's own furigana.
      script: null,
    });
  });

  /**
   * Every kana is seeded once per script, so か and カ share the prompt `ka`. The prompt has to say
   * which, or it has two right answers — the same reason ぢ/づ are excluded from the deck.
   */
  it("tells a seeded kana prompt which script to answer in", async () => {
    seed(db);
    const body = await session("?kind=kana&size=100");

    const withScript = body.session.cards.filter(
      (card) => (card.prompt as { script?: string | null }).script != null,
    );
    expect(withScript).toHaveLength(body.session.cards.length);

    const scripts = new Set(
      body.session.cards.map((card) => (card.prompt as { script?: string }).script),
    );
    expect([...scripts].toSorted()).toEqual(["hiragana", "katakana"]);

    // The prompt says the script but never the kana itself.
    for (const card of body.session.cards) {
      expect(JSON.stringify(card.prompt)).not.toContain(card.entry.sourceText);
    }
  });

  it("still carries the full answer for the reveal", async () => {
    await createDraft();
    const body = await session("?size=10");
    const focusMeaning = body.session.cards.find((card) => card.mode === "focus_meaning");

    expect(focusMeaning?.entry.focusTranslation).toBe("hot");
    expect(focusMeaning?.entry.segments[2]).toEqual({ text: "暑", reading: "あつ" });
  });

  it("does not offer a retired card", async () => {
    const created = await createDraft();
    await patch(`/api/entries/${created.entry.id}`, { focusTranslation: null });

    const body = await session("?size=20");
    expect(body.session.cards.some((card) => card.mode === "focus_meaning")).toBe(false);
  });

  it("returns an empty session when nothing matches, rather than erroring", async () => {
    const body = await session("?size=5");

    expect(body.session.cards).toEqual([]);
  });

  it("rejects an unknown mode", async () => {
    expect((await app.request("/api/exercise/session?modes=telepathy")).status).toBe(400);
  });
});

describe("POST /api/reviews", () => {
  const firstCard = async () => {
    seed(db);
    const body = (await (await app.request("/api/exercise/session?size=1")).json()) as {
      session: { cards: { cardId: string }[] };
    };
    return body.session.cards[0]?.cardId ?? "";
  };

  it("records the review and returns the updated tally", async () => {
    const cardId = await firstCard();
    const response = await post("/api/reviews", { cardId, grade: "partial" });
    const body = (await response.json()) as {
      review: { id: string; reviewedAt: string };
      tally: { seenCount: number; partialCount: number; lastGrade: Grade };
    };

    expect(response.status).toBe(201);
    expect(body.review.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(body.tally).toMatchObject({ seenCount: 1, partialCount: 1, lastGrade: "partial" });
  });

  it("accumulates across reviews", async () => {
    const cardId = await firstCard();

    for (const grade of ["fail", "fail", "success"] as const) {
      // Sequential on purpose: each review builds on the previous tally, and `lastGrade` is only
      // meaningful in order. Promise.all here would race the upsert and test nothing.
      // eslint-disable-next-line no-await-in-loop
      await post("/api/reviews", { cardId, grade });
    }

    const body = (await (await post("/api/reviews", { cardId, grade: "partial" })).json()) as {
      tally: { seenCount: number; failCount: number; lastGrade: Grade };
    };
    expect(body.tally).toMatchObject({ seenCount: 4, failCount: 2, lastGrade: "partial" });
  });

  it("rejects a grade outside the three", async () => {
    const cardId = await firstCard();

    expect((await post("/api/reviews", { cardId, grade: "excellent" })).status).toBe(400);
  });

  it("404s for a card that does not exist", async () => {
    expect((await post("/api/reviews", { cardId: "nope", grade: "success" })).status).toBe(404);
  });

  it("rejects a missing body field", async () => {
    expect((await post("/api/reviews", { grade: "success" })).status).toBe(400);
  });
});

describe("GET /api/stats", () => {
  it("rolls up entries, cards and reviews per mode", async () => {
    seed(db);
    const created = await createDraft();
    const body = (await (await app.request("/api/exercise/session?kind=custom&size=3")).json()) as {
      session: { cards: { cardId: string; mode: ExerciseMode }[] };
    };
    const writing = body.session.cards.find((card) => card.mode === "writing");
    await post("/api/reviews", { cardId: writing?.cardId ?? "", grade: "fail" });

    const stats = (await (await app.request("/api/stats")).json()) as {
      stats: {
        entries: { total: number; kana: number; custom: number };
        reviews: { total: number; failCount: number };
        unseen: number;
        byMode: { mode: ExerciseMode; cards: number; seen: number; failCount: number }[];
      };
    };

    expect(stats.stats.entries).toMatchObject({ kana: 204, custom: 1, total: 205 });
    expect(stats.stats.reviews).toMatchObject({ total: 1, failCount: 1 });
    expect(stats.stats.byMode.find((mode) => mode.mode === "writing")).toMatchObject({
      cards: 1,
      seen: 1,
      failCount: 1,
    });
    expect(stats.stats.unseen).toBe(206);
    expect(created.entry.id).toBeTruthy();
  });

  it("reports zeroes for an empty database", async () => {
    const stats = (await (await app.request("/api/stats")).json()) as {
      stats: { entries: { total: number }; reviews: { total: number } };
    };

    expect(stats.stats.entries.total).toBe(0);
    expect(stats.stats.reviews.total).toBe(0);
  });
});

describe("GET /api/kana", () => {
  it("serves the reference chart with its deck size", async () => {
    const body = (await (await app.request("/api/kana")).json()) as {
      kana: { hiragana: string; romaji: string; inDeck: boolean }[];
      deckSize: number;
    };

    expect(body.deckSize).toBe(102);
    expect(body.kana.length).toBeGreaterThan(body.deckSize);
    expect(body.kana.find((kana) => kana.hiragana === "ぢ")?.inDeck).toBe(false);
  });
});

describe("errors", () => {
  it("returns the standard shape for an unknown route", async () => {
    expect((await app.request("/api/nope")).status).toBe(404);
  });

  it("returns 400 rather than 500 for a malformed JSON body", async () => {
    const response = await app.request("/api/entries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{ not json",
    });

    expect(response.status).toBe(400);
  });
});
