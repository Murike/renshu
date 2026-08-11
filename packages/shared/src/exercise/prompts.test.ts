import { describe, expect, it } from "vitest";
import type { Entry } from "../content/entry";
import { buildPrompt, hideReadingsInFocus } from "./prompts";

const entry: Entry = {
  id: "e1",
  kind: "custom",
  script: null,
  sourceText: "今日は暑いです",
  segments: [
    { text: "今日", reading: "きょう" },
    { text: "は" },
    { text: "暑", reading: "あつ" },
    { text: "い" },
  ],
  reading: "きょうはあついです",
  romaji: "kyouhaatsuidesu",
  focus: { start: 2, end: 4 },
  focusText: "暑い",
  focusAnswer: "あつい",
  translation: "It's hot today",
  focusTranslation: "hot",
  tags: [],
  notes: null,
  createdAt: "2026-08-11T00:00:00.000Z",
  updatedAt: "2026-08-11T00:00:00.000Z",
};

describe("hideReadingsInFocus", () => {
  it("strips the readings inside the focus and keeps the rest", () => {
    expect(hideReadingsInFocus(entry.segments, entry.focus)).toEqual([
      { text: "今日", reading: "きょう" },
      { text: "は" },
      { text: "暑" },
      { text: "い" },
    ]);
  });

  it("does not mutate the input", () => {
    const segments = [{ text: "暑", reading: "あつ" }];
    hideReadingsInFocus(segments, { start: 0, end: 1 });

    expect(segments[0]?.reading).toBe("あつ");
  });
});

describe("buildPrompt", () => {
  it("prompts the romaji drill with the romaji only", () => {
    expect(buildPrompt("romaji_to_kana", entry)).toEqual({
      mode: "romaji_to_kana",
      romaji: "kyouhaatsuidesu",
    });
  });

  // The answer-leak guard: reading the focus is the exercise.
  it("prompts focus_meaning with the sentence but no furigana on the focus", () => {
    const prompt = buildPrompt("focus_meaning", entry);

    expect(prompt).toMatchObject({ mode: "focus_meaning", focus: { start: 2, end: 4 } });
    expect(prompt).not.toHaveProperty("focusTranslation");
    if (prompt?.mode !== "focus_meaning") throw new Error("wrong mode");
    expect(prompt.segments[2]).toEqual({ text: "暑" });
    expect(prompt.segments[0]).toEqual({ text: "今日", reading: "きょう" });
  });

  it("prompts writing with the translation only, never the Japanese", () => {
    const prompt = buildPrompt("writing", entry);

    expect(prompt).toEqual({ mode: "writing", translation: "It's hot today" });
    expect(JSON.stringify(prompt)).not.toContain("暑");
  });

  it("returns null where the entry cannot support the mode", () => {
    expect(buildPrompt("focus_meaning", { ...entry, focusTranslation: null })).toBeNull();
    expect(buildPrompt("writing", { ...entry, translation: null })).toBeNull();
    expect(buildPrompt("romaji_to_kana", { ...entry, romaji: "" })).toBeNull();
  });

  it("prompts a seeded kana with its romaji", () => {
    const kana: Entry = {
      ...entry,
      kind: "kana",
      script: "hiragana",
      sourceText: "きゃ",
      segments: [{ text: "きゃ" }],
      reading: "きゃ",
      romaji: "kya",
      focus: { start: 0, end: 1 },
      focusText: "きゃ",
      focusAnswer: null,
      translation: null,
      focusTranslation: null,
    };

    expect(buildPrompt("romaji_to_kana", kana)).toEqual({ mode: "romaji_to_kana", romaji: "kya" });
  });
});
