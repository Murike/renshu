import { z } from "zod";
import { focusProblem } from "./segments";

export const SegmentSchema = z.object({
  text: z.string().min(1),
  reading: z.string().min(1).optional(),
});

export const SegmentsSchema = z.array(SegmentSchema).min(1);

export const FocusRangeSchema = z.object({
  start: z.number().int().min(0),
  end: z.number().int().min(1),
});

/**
 * The register form's fields, without cross-field checks, so PATCH can `.partial()` it.
 *
 * `translation` and `focusTranslation` are both required: the register flow states that a
 * translation is always stored, and that the focus gets its own. `focusAnswer` is the user's own
 * statement of what they wanted to produce — since the platform never marks an answer (ADR 0004),
 * that is the reference they grade themselves against on reveal.
 */
export const EntryFieldsSchema = z.object({
  segments: SegmentsSchema,
  focus: FocusRangeSchema,
  focusAnswer: z.string().min(1),
  translation: z.string().min(1),
  focusTranslation: z.string().min(1),
  tags: z.array(z.string().min(1)).default([]),
  notes: z.string().optional(),
});

/**
 * A new entry. Derived fields (source text, reading, romaji) are never accepted from the client —
 * the server recomputes them with `deriveContent`.
 *
 * The focus check delegates to `focusProblem` so the schema and the server's post-merge check on
 * PATCH cannot disagree about what a valid range is.
 */
export const EntryDraftSchema = EntryFieldsSchema.superRefine((draft, ctx) => {
  const problem = focusProblem(draft.segments, draft.focus);
  if (problem !== null) {
    ctx.addIssue({ code: "custom", message: problem, path: ["focus"], input: draft.focus });
  }
});

/**
 * Shallow merge on update: an absent key means unchanged, and an explicit `null` **clears** the
 * field. That is why this is not simply `EntryFieldsSchema.partial()` — `.partial()` only makes a
 * field optional, so `null` would be rejected and clearing a translation would be impossible.
 *
 * Only the columns that are nullable in the database can be cleared. `segments`, `focus` and `tags`
 * can be replaced but never emptied to null, so they stay merely optional.
 *
 * The focus range is re-checked server-side against the merged segments, since a patch that shortens
 * the text can invalidate a focus the client never mentioned.
 */
export const EntryPatchSchema = z.object({
  segments: SegmentsSchema.optional(),
  focus: FocusRangeSchema.optional(),
  focusAnswer: z.string().min(1).nullable().optional(),
  translation: z.string().min(1).nullable().optional(),
  focusTranslation: z.string().min(1).nullable().optional(),
  tags: z.array(z.string().min(1)).optional(),
  notes: z.string().min(1).nullable().optional(),
});

/** The live preview needs only the text and the focus — no translations yet. */
export const PreviewRequestSchema = z.object({
  segments: SegmentsSchema,
  focus: FocusRangeSchema,
});

export type EntryDraft = z.infer<typeof EntryDraftSchema>;
export type EntryPatch = z.infer<typeof EntryPatchSchema>;
export type PreviewRequest = z.infer<typeof PreviewRequestSchema>;
