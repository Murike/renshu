/**
 * The vocabulary of the domain. These unions are referenced by the Zod schemas, the Drizzle
 * columns, and the Vue components, so they live here rather than being restated per package.
 */

/** How an entry got into the system. `kana` rows are seeded from the canonical table. */
export const ENTRY_KINDS = ["kana", "custom"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/** Which script a seeded kana entry belongs to. Null for `custom` entries. */
export const SCRIPTS = ["hiragana", "katakana"] as const;
export type Script = (typeof SCRIPTS)[number];

/**
 * Exercise modes. An entry fans out to one card per mode it can support — see the
 * `exercise-engine` skill for the eligibility rules.
 */
export const EXERCISE_MODES = ["romaji_to_kana", "focus_meaning", "writing"] as const;
export type ExerciseMode = (typeof EXERCISE_MODES)[number];

/**
 * Self-assessed outcome of a single review. The platform never derives this — the user chooses.
 * `partial` is a first-class outcome, not a tie-breaker: see ADR 0004.
 */
export const GRADES = ["success", "partial", "fail"] as const;
export type Grade = (typeof GRADES)[number];
