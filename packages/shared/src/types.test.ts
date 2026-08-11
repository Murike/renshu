import { describe, expect, it } from "vitest";
import { ENTRY_KINDS, EXERCISE_MODES, GRADES } from "./types";

describe("domain vocabulary", () => {
  // Three grades is a product decision, not an implementation detail (ADR 0004). A fourth grade,
  // or losing `partial`, changes what the telemetry means — this test makes that deliberate.
  it("has exactly three self-assessed grades", () => {
    expect(GRADES).toEqual(["success", "partial", "fail"]);
  });

  it("has one exercise mode per practice style in the spec", () => {
    expect(EXERCISE_MODES).toEqual(["romaji_to_kana", "focus_meaning", "writing"]);
  });

  it("distinguishes seeded kana from registered content", () => {
    expect(ENTRY_KINDS).toEqual(["kana", "custom"]);
  });
});
