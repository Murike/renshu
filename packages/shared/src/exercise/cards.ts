import type { EntryKind, ExerciseMode } from "../types";

/**
 * The parts of an entry that decide which cards it can support. Deliberately structural rather
 * than a full entry row, so this stays usable from the browser and from a migration script.
 */
export type ModeEligibility = {
  kind: EntryKind;
  reading: string;
  translation: string | null;
  focusTranslation: string | null;
};

const present = (value: string | null | undefined): boolean =>
  value !== null && value !== undefined && value.trim().length > 0;

/**
 * Which modes an entry can be drilled in. Cards are derived from this, never hand-created, and are
 * reconciled whenever the entry changes — see the `exercise-engine` skill.
 *
 * Seeded kana only ever get `romaji_to_kana`: they have no sentence to translate and nothing to
 * write out by hand.
 */
export const eligibleModes = (entry: ModeEligibility): readonly ExerciseMode[] => {
  if (!present(entry.reading) && entry.kind === "kana") return [];
  if (entry.kind === "kana") return ["romaji_to_kana"];

  const modes: ExerciseMode[] = [];
  if (present(entry.reading)) modes.push("romaji_to_kana");
  if (present(entry.focusTranslation)) modes.push("focus_meaning");
  if (present(entry.translation)) modes.push("writing");
  return modes;
};
