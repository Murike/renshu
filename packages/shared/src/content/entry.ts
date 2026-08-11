import { z } from "zod";
import { ENTRY_KINDS, SCRIPTS } from "../types";
import { FocusRangeSchema, SegmentsSchema } from "./schemas";

/**
 * An entry as the API returns it and the web app consumes it. The stored row keeps `segments` and
 * `tags` as JSON text and the focus range as two columns; this is the shape once those are parsed,
 * which is why it lives here rather than being inferred from the Drizzle table.
 */
export const EntrySchema = z.object({
  id: z.string(),
  kind: z.enum(ENTRY_KINDS),
  /** Set only on seeded kana. */
  script: z.enum(SCRIPTS).nullable(),
  sourceText: z.string(),
  segments: SegmentsSchema,
  reading: z.string(),
  romaji: z.string(),
  focus: FocusRangeSchema,
  focusText: z.string(),
  focusAnswer: z.string().nullable(),
  translation: z.string().nullable(),
  focusTranslation: z.string().nullable(),
  tags: z.array(z.string()),
  notes: z.string().nullable(),
  /** ISO-8601 UTC, written by the database. */
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Entry = z.infer<typeof EntrySchema>;
