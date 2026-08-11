import { describe, expect, it } from "vitest";
import {
  deriveContent,
  deriveReading,
  deriveRomaji,
  focusProblem,
  joinSegments,
  mergeSegments,
  mergeWithFocus,
  remapFocus,
  segmentize,
  splitSegment,
  splitWithFocus,
  type Segment,
} from "./segments";

/** 今日は暑いです with furigana on the two kanji — the running example from the spec. */
const kyou: Segment[] = [
  { text: "今", reading: "きょ" },
  { text: "日", reading: "う" },
  { text: "は" },
  { text: "暑", reading: "あつ" },
  { text: "い" },
  { text: "で" },
  { text: "す" },
];

describe("segmentize", () => {
  it("produces one segment per character", () => {
    expect(segmentize("今日は")).toEqual([{ text: "今" }, { text: "日" }, { text: "は" }]);
  });

  it("keeps a combination's small kana as its own segment, so it can take a reading", () => {
    expect(segmentize("きゃ")).toEqual([{ text: "き" }, { text: "ゃ" }]);
  });

  // split("") would break these into lone surrogates.
  it("does not split characters outside the basic multilingual plane", () => {
    expect(segmentize("𠮟る")).toEqual([{ text: "𠮟" }, { text: "る" }]);
  });

  it("returns nothing for empty text", () => {
    expect(segmentize("")).toEqual([]);
  });
});

describe("the source-text invariant", () => {
  it("joins segments back into the original text", () => {
    expect(joinSegments(segmentize("今日は暑いです"))).toBe("今日は暑いです");
  });

  it("survives a merge", () => {
    const merged = mergeSegments(segmentize("今日は暑いです"), { start: 0, end: 2 });

    expect(joinSegments(merged)).toBe("今日は暑いです");
  });

  it("survives a split", () => {
    const merged = mergeSegments(segmentize("今日は暑いです"), { start: 0, end: 2 });

    expect(joinSegments(splitSegment(merged, 0))).toBe("今日は暑いです");
  });
});

describe("deriveReading", () => {
  it("uses each segment's reading, falling back to its own text", () => {
    expect(deriveReading(kyou)).toBe("きょうはあついです");
  });

  it("leaves a kanji in place when nobody supplied a reading", () => {
    expect(deriveReading([{ text: "今" }, { text: "は" }])).toBe("今は");
  });
});

describe("deriveRomaji", () => {
  it("transliterates the derived reading", () => {
    expect(deriveRomaji(kyou)).toBe("kyouhaatsuidesu");
  });
});

describe("mergeSegments", () => {
  it("combines the text and the readings into one segment", () => {
    expect(mergeSegments(kyou, { start: 0, end: 2 })[0]).toEqual({
      text: "今日",
      reading: "きょう",
    });
  });

  it("leaves the reading unset when none of the parts had one", () => {
    const merged = mergeSegments([{ text: "今" }, { text: "日" }, { text: "は" }], {
      start: 0,
      end: 2,
    });

    expect(merged[0]).toEqual({ text: "今日" });
  });

  it("does not change the derived reading", () => {
    expect(deriveReading(mergeSegments(kyou, { start: 0, end: 2 }))).toBe(deriveReading(kyou));
  });

  it("is a no-op for a range of fewer than two segments", () => {
    expect(mergeSegments(kyou, { start: 1, end: 2 })).toEqual(kyou);
  });
});

describe("splitSegment", () => {
  it("splits a merged segment back into characters", () => {
    const merged = mergeSegments(kyou, { start: 0, end: 2 });

    expect(splitSegment(merged, 0).slice(0, 2)).toEqual([{ text: "今" }, { text: "日" }]);
  });

  it("is a no-op for an index that does not exist", () => {
    expect(splitSegment(kyou, 99)).toEqual(kyou);
  });
});

describe("remapFocus", () => {
  it("shifts the focus left when the merge happens before it", () => {
    // Merging 今+日 removes one segment, so 暑い moves from [3,5) to [2,4).
    expect(remapFocus({ start: 3, end: 5 }, { start: 0, end: 2 })).toEqual({ start: 2, end: 4 });
  });

  it("leaves the focus alone when the merge happens after it", () => {
    expect(remapFocus({ start: 0, end: 2 }, { start: 3, end: 5 })).toEqual({ start: 0, end: 2 });
  });

  it("collapses to the merged segment when the merge covers the focus", () => {
    expect(remapFocus({ start: 0, end: 1 }, { start: 0, end: 2 })).toEqual({ start: 0, end: 1 });
  });

  it("keeps a focus that contains the merge covering the same text", () => {
    expect(remapFocus({ start: 0, end: 4 }, { start: 1, end: 3 })).toEqual({ start: 0, end: 3 });
  });
});

describe("mergeWithFocus", () => {
  // The acceptance criterion from specs/v1-foundation: the focus must survive an earlier merge.
  it("keeps the focus pointing at the same text", () => {
    const before = { segments: kyou, focus: { start: 3, end: 5 } };
    const focusedTextBefore = joinSegments(
      before.segments.slice(before.focus.start, before.focus.end),
    );

    const after = mergeWithFocus(before.segments, before.focus, { start: 0, end: 2 });
    const focusedTextAfter = joinSegments(after.segments.slice(after.focus.start, after.focus.end));

    expect(focusedTextBefore).toBe("暑い");
    expect(focusedTextAfter).toBe("暑い");
  });
});

describe("splitWithFocus", () => {
  // The mirror of the merge case: splitting adds segments, so a split before the focus must push it.
  it("keeps the focus pointing at the same text when the split is before it", () => {
    const merged = mergeWithFocus(kyou, { start: 3, end: 5 }, { start: 0, end: 2 });
    expect(joinSegments(merged.segments.slice(merged.focus.start, merged.focus.end))).toBe("暑い");

    const split = splitWithFocus(merged.segments, merged.focus, 0);

    expect(split.focus).toEqual({ start: 3, end: 5 });
    expect(joinSegments(split.segments.slice(split.focus.start, split.focus.end))).toBe("暑い");
  });

  it("leaves the focus alone when the split is after it", () => {
    const merged = mergeWithFocus(kyou, { start: 0, end: 2 }, { start: 3, end: 5 });
    const split = splitWithFocus(merged.segments, merged.focus, merged.segments.length - 2);

    expect(split.focus).toEqual({ start: 0, end: 2 });
  });

  it("widens the focus when the split happens inside it", () => {
    const merged = mergeWithFocus(kyou, { start: 0, end: 3 }, { start: 0, end: 2 });
    expect(merged.focus).toEqual({ start: 0, end: 2 });

    const split = splitWithFocus(merged.segments, merged.focus, 0);

    expect(split.focus).toEqual({ start: 0, end: 3 });
    expect(joinSegments(split.segments.slice(split.focus.start, split.focus.end))).toBe("今日は");
  });

  it("is a no-op for a single-character segment", () => {
    const split = splitWithFocus(kyou, { start: 3, end: 5 }, 2);

    expect(split.focus).toEqual({ start: 3, end: 5 });
    expect(split.segments).toHaveLength(kyou.length);
  });
});

describe("focusProblem", () => {
  it("accepts a range within the segments", () => {
    expect(focusProblem(kyou, { start: 3, end: 5 })).toBeNull();
  });

  it("rejects an empty range", () => {
    expect(focusProblem(kyou, { start: 2, end: 2 })).toMatch(/at least one/);
  });

  it("rejects a range past the end", () => {
    expect(focusProblem(kyou, { start: 5, end: 99 })).toMatch(/past the end/);
  });
});

describe("deriveContent", () => {
  it("derives everything the register preview and the stored row need", () => {
    expect(deriveContent(kyou, { start: 3, end: 5 })).toEqual({
      sourceText: "今日は暑いです",
      reading: "きょうはあついです",
      romaji: "kyouhaatsuidesu",
      focusText: "暑い",
      warnings: [],
    });
  });

  it("warns about kanji left without a reading instead of refusing them", () => {
    const partial: Segment[] = [{ text: "今" }, { text: "日" }, { text: "は" }];

    expect(deriveContent(partial, { start: 0, end: 2 })).toMatchObject({
      sourceText: "今日は",
      reading: "今日は",
      focusText: "今日",
      warnings: [{ code: "unread_characters", characters: ["今", "日"] }],
    });
  });
});
