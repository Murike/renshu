import { kanaToRomaji, unreadCharacters } from "../kana/romaji";

/**
 * One unit of text that may carry a reading. Usually a single character, but adjacent segments can
 * be merged so one reading spans several — 今日 reads きょう as a unit. See ADR 0002.
 */
export type Segment = {
  text: string;
  reading?: string;
};

/** Half-open range of segment indices, `[start, end)`. Never a character offset — see ADR 0002. */
export type FocusRange = {
  start: number;
  end: number;
};

export type ContentWarning = {
  code: "unread_characters";
  characters: readonly string[];
};

export type DerivedContent = {
  sourceText: string;
  reading: string;
  romaji: string;
  focusText: string;
  warnings: readonly ContentWarning[];
};

/**
 * Splits text into one segment per grapheme. Uses `Intl.Segmenter` rather than `split("")` so
 * surrogate pairs and combining marks stay intact.
 */
export const segmentize = (text: string): Segment[] =>
  [...new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(text)].map((piece) => ({
    text: piece.segment,
  }));

/** The invariant: an entry's source text is always exactly its segments joined. */
export const joinSegments = (segments: readonly Segment[]): string =>
  segments.map((segment) => segment.text).join("");

/** A segment with no reading is already kana (or punctuation), so its own text is the reading. */
export const deriveReading = (segments: readonly Segment[]): string =>
  segments.map((segment) => segment.reading ?? segment.text).join("");

export const deriveRomaji = (segments: readonly Segment[]): string =>
  kanaToRomaji(deriveReading(segments));

export const sliceFocus = (segments: readonly Segment[], focus: FocusRange): Segment[] =>
  segments.slice(focus.start, focus.end);

/**
 * Merges `range` into a single segment. The merged reading is the concatenation of what each part
 * contributed; if none of the parts had a reading, the result has none either, so merging two
 * unread kanji does not invent a reading for them.
 */
export const mergeSegments = (segments: readonly Segment[], range: FocusRange): Segment[] => {
  if (range.end - range.start < 2) return [...segments];

  const span = segments.slice(range.start, range.end);
  const text = joinSegments(span);
  const reading = span.some((segment) => segment.reading !== undefined)
    ? deriveReading(span)
    : undefined;

  return [
    ...segments.slice(0, range.start),
    reading === undefined ? { text } : { text, reading },
    ...segments.slice(range.end),
  ];
};

/**
 * Splits a merged segment back into graphemes. The reading is dropped — there is no way to know
 * how it distributed across the characters, and guessing is exactly what this model avoids.
 */
export const splitSegment = (segments: readonly Segment[], index: number): Segment[] => {
  const segment = segments[index];
  if (segment === undefined) return [...segments];

  return [...segments.slice(0, index), ...segmentize(segment.text), ...segments.slice(index + 1)];
};

/**
 * Moves a focus range across a merge. A merge earlier in the text removes segments, so untouched
 * indices shift left; a merge that overlaps the focus collapses to the merged segment.
 */
export const remapFocus = (focus: FocusRange, merged: FocusRange): FocusRange => {
  const removed = Math.max(merged.end - merged.start - 1, 0);

  const remap = (index: number, whenInside: number): number => {
    if (index <= merged.start) return index;
    if (index >= merged.end) return index - removed;
    return whenInside;
  };

  return {
    start: remap(focus.start, merged.start),
    end: remap(focus.end, merged.start + 1),
  };
};

/** Merge and carry the focus with it. Use this rather than remembering to call both. */
export const mergeWithFocus = (
  segments: readonly Segment[],
  focus: FocusRange,
  range: FocusRange,
): { segments: Segment[]; focus: FocusRange } => ({
  segments: mergeSegments(segments, range),
  focus: remapFocus(focus, range),
});

/**
 * Moves a focus range across a split, which is the mirror of `remapFocus`: a split adds segments, so
 * indices after it shift right, and a split inside the focus widens it.
 */
export const remapFocusAfterSplit = (
  focus: FocusRange,
  index: number,
  added: number,
): FocusRange => {
  if (added <= 0) return focus;
  if (index >= focus.end) return focus;
  if (index < focus.start) return { start: focus.start + added, end: focus.end + added };
  return { start: focus.start, end: focus.end + added };
};

/** Split and carry the focus with it — the counterpart to `mergeWithFocus`. */
export const splitWithFocus = (
  segments: readonly Segment[],
  focus: FocusRange,
  index: number,
): { segments: Segment[]; focus: FocusRange } => {
  const next = splitSegment(segments, index);

  return {
    segments: next,
    focus: remapFocusAfterSplit(focus, index, next.length - segments.length),
  };
};

/** Why a focus range is invalid, or null when it is fine. Shared by the schema and the server. */
export const focusProblem = (segments: readonly Segment[], focus: FocusRange): string | null => {
  if (focus.end <= focus.start) return "Focus must cover at least one segment.";
  if (focus.end > segments.length) return "Focus extends past the end of the text.";
  return null;
};

/**
 * Everything derived from segments. The server stores these and the register preview displays
 * them, both by calling this — which is why the derivations live in a runtime-agnostic package.
 *
 * Unread characters produce a warning, never an error: an incomplete entry is the user's
 * prerogative (ADR 0002).
 */
export const deriveContent = (segments: readonly Segment[], focus: FocusRange): DerivedContent => {
  const reading = deriveReading(segments);
  const unread = unreadCharacters(reading);

  return {
    sourceText: joinSegments(segments),
    reading,
    romaji: kanaToRomaji(reading),
    focusText: joinSegments(sliceFocus(segments, focus)),
    warnings: unread.length > 0 ? [{ code: "unread_characters", characters: unread } as const] : [],
  };
};
