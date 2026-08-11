import { describe, expect, it } from "vitest";
import { eligibleModes, type ModeEligibility } from "./cards";

const custom = (overrides: Partial<ModeEligibility> = {}): ModeEligibility => ({
  kind: "custom",
  reading: "きょうはあついです",
  translation: "It's hot today.",
  focusTranslation: "hot",
  ...overrides,
});

describe("eligibleModes", () => {
  it("gives a fully filled entry all three modes", () => {
    expect(eligibleModes(custom())).toEqual(["romaji_to_kana", "focus_meaning", "writing"]);
  });

  it("gives a seeded kana only the romaji drill", () => {
    expect(
      eligibleModes({ kind: "kana", reading: "か", translation: null, focusTranslation: null }),
    ).toEqual(["romaji_to_kana"]);
  });

  it("drops focus_meaning when the focus has no translation", () => {
    expect(eligibleModes(custom({ focusTranslation: null }))).toEqual([
      "romaji_to_kana",
      "writing",
    ]);
  });

  it("drops writing when there is no translation", () => {
    expect(eligibleModes(custom({ translation: null }))).toEqual([
      "romaji_to_kana",
      "focus_meaning",
    ]);
  });

  it("drops the romaji drill when there is no reading", () => {
    expect(eligibleModes(custom({ reading: "" }))).toEqual(["focus_meaning", "writing"]);
  });

  it("treats whitespace as absent", () => {
    expect(eligibleModes(custom({ translation: "   ", focusTranslation: "\n" }))).toEqual([
      "romaji_to_kana",
    ]);
  });

  it("returns nothing for an entry with nothing to drill", () => {
    expect(
      eligibleModes({ kind: "custom", reading: "", translation: null, focusTranslation: null }),
    ).toEqual([]);
    expect(
      eligibleModes({ kind: "kana", reading: "", translation: null, focusTranslation: null }),
    ).toEqual([]);
  });
});
