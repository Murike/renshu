import { EntrySchema, EXERCISE_MODES, type FocusRange, type Segment } from "@renshu/shared";
import { z } from "zod";
import { postJson, request } from "./client";

const ReconcileSchema = z.object({
  created: z.array(z.enum(EXERCISE_MODES)),
  revived: z.array(z.enum(EXERCISE_MODES)),
  retired: z.array(z.enum(EXERCISE_MODES)),
});

const WarningsSchema = z.array(
  z.object({ code: z.literal("unread_characters"), characters: z.array(z.string()) }),
);

const CreatedEntrySchema = z.object({
  entry: EntrySchema,
  cards: ReconcileSchema,
  warnings: WarningsSchema,
});

const EntryListSchema = z.object({ entries: z.array(EntrySchema) });

export type CreatedEntry = z.infer<typeof CreatedEntrySchema>;

export type EntryDraftInput = {
  segments: readonly Segment[];
  focus: FocusRange;
  focusAnswer: string;
  translation: string;
  focusTranslation: string;
  tags: readonly string[];
  notes?: string;
};

/** Derived fields are deliberately not sent — the server recomputes them. */
export const createEntry = (draft: EntryDraftInput) =>
  postJson("/api/entries", CreatedEntrySchema, draft);

export const listEntries = (params: { kind?: string; search?: string; limit?: number } = {}) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }

  return request(`/api/entries?${query.toString()}`, EntryListSchema);
};

/**
 * Absent key = unchanged, explicit `null` = clear. Re-segmenting an entry is not editable here in
 * v1 — delete and register it again.
 */
export type EntryPatchInput = {
  focusAnswer?: string | null;
  translation?: string | null;
  focusTranslation?: string | null;
  tags?: readonly string[];
  notes?: string | null;
};

export const patchEntry = (id: string, patch: EntryPatchInput) =>
  request(`/api/entries/${id}`, CreatedEntrySchema, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const deleteEntry = async (id: string): Promise<void> => {
  const response = await fetch(`/api/entries/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error(`Could not delete entry (${response.status}).`);
};
