import type { Entry } from "../content/entry";
import type { FocusRange, Segment } from "../content/segments";
import type { ExerciseMode } from "../types";

/**
 * What a card shows *before* the reveal. Built here rather than in the web app so a prompt cannot
 * accidentally carry its own answer — see the `frontend` and `exercise-engine` skills.
 */
export type ExercisePrompt =
  | { mode: "romaji_to_kana"; romaji: string }
  | { mode: "focus_meaning"; segments: readonly Segment[]; focus: FocusRange }
  | { mode: "writing"; translation: string };

/**
 * Drops the readings inside the focus range. Reading the focus is the exercise in `focus_meaning`,
 * so its furigana would give the answer away; the rest of the sentence keeps its readings, because
 * the context is there to be read, not tested.
 */
export const hideReadingsInFocus = (segments: readonly Segment[], focus: FocusRange): Segment[] =>
  segments.map((segment, index) =>
    index >= focus.start && index < focus.end ? { text: segment.text } : { ...segment },
  );

/**
 * Null when the entry cannot support the mode — the same conditions `eligibleModes` uses, so an
 * active card always yields a prompt.
 */
export const buildPrompt = (mode: ExerciseMode, entry: Entry): ExercisePrompt | null => {
  switch (mode) {
    case "romaji_to_kana":
      return entry.romaji.length > 0 ? { mode, romaji: entry.romaji } : null;

    case "focus_meaning":
      return entry.focusTranslation === null
        ? null
        : { mode, segments: hideReadingsInFocus(entry.segments, entry.focus), focus: entry.focus };

    case "writing":
      return entry.translation === null ? null : { mode, translation: entry.translation };
  }
};
