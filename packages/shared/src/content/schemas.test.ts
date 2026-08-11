import { describe, expect, expectTypeOf, it } from "vitest";
import type { z } from "zod";
import type { Segment } from "./segments";
import { EntryDraftSchema, EntryPatchSchema, SegmentSchema } from "./schemas";

const draft = {
  segments: [{ text: "今", reading: "きょ" }, { text: "日", reading: "う" }, { text: "は" }],
  focus: { start: 0, end: 2 },
  focusAnswer: "きょう",
  translation: "Today",
  focusTranslation: "today",
};

describe("SegmentSchema", () => {
  it("matches the hand-written Segment type", () => {
    expectTypeOf<z.infer<typeof SegmentSchema>>().toEqualTypeOf<Segment>();
  });

  it("rejects an empty reading rather than storing a blank one", () => {
    expect(SegmentSchema.safeParse({ text: "今", reading: "" }).success).toBe(false);
  });

  it("accepts a segment with no reading at all", () => {
    expect(SegmentSchema.safeParse({ text: "は" }).success).toBe(true);
  });
});

describe("EntryDraftSchema", () => {
  it("accepts a complete draft and defaults tags to empty", () => {
    const parsed = EntryDraftSchema.safeParse(draft);

    expect(parsed.success).toBe(true);
    expect(parsed.data?.tags).toEqual([]);
  });

  it.each(["focusAnswer", "translation", "focusTranslation"])("requires %s", (field) => {
    const { [field]: _omitted, ...rest } = draft as Record<string, unknown>;

    expect(EntryDraftSchema.safeParse(rest).success).toBe(false);
  });

  it("rejects an entry with no segments", () => {
    expect(EntryDraftSchema.safeParse({ ...draft, segments: [] }).success).toBe(false);
  });

  describe("focus range", () => {
    it("rejects an empty range, reporting the problem on the focus", () => {
      const parsed = EntryDraftSchema.safeParse({ ...draft, focus: { start: 1, end: 1 } });

      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.path).toEqual(["focus"]);
      expect(parsed.error?.issues[0]?.message).toMatch(/at least one/);
    });

    it("rejects a range that runs past the last segment", () => {
      const parsed = EntryDraftSchema.safeParse({ ...draft, focus: { start: 0, end: 9 } });

      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.message).toMatch(/past the end/);
    });

    it("accepts a range covering the whole text", () => {
      expect(EntryDraftSchema.safeParse({ ...draft, focus: { start: 0, end: 3 } }).success).toBe(
        true,
      );
    });
  });
});

describe("EntryPatchSchema", () => {
  it("accepts a single field", () => {
    expect(EntryPatchSchema.safeParse({ translation: "It is hot" }).success).toBe(true);
  });

  it("accepts an empty patch", () => {
    expect(EntryPatchSchema.safeParse({}).success).toBe(true);
  });

  it("still validates the fields it is given", () => {
    expect(EntryPatchSchema.safeParse({ translation: "" }).success).toBe(false);
  });
});
