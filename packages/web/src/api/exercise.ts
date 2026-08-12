import {
  EntrySchema,
  EXERCISE_MODES,
  FocusRangeSchema,
  GRADES,
  SCRIPTS,
  SegmentSchema,
  type ExerciseMode,
  type Grade,
} from "@renshu/shared";
import { z } from "zod";
import { postJson, request } from "./client";

/** Mirrors `ExercisePrompt` in shared — a prompt never carries its own answer. */
const PromptSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("romaji_to_kana"),
    romaji: z.string(),
    /** Which script to answer in; null for registered content, whose reading may mix scripts. */
    script: z.enum(SCRIPTS).nullable(),
  }),
  z.object({
    mode: z.literal("focus_meaning"),
    segments: z.array(SegmentSchema),
    focus: FocusRangeSchema,
  }),
  z.object({ mode: z.literal("writing"), translation: z.string() }),
]);

const TallySchema = z
  .object({
    successCount: z.number(),
    partialCount: z.number(),
    failCount: z.number(),
    lastSeenAt: z.string().nullable(),
  })
  .nullable();

const ExerciseCardSchema = z.object({
  cardId: z.string(),
  mode: z.enum(EXERCISE_MODES),
  prompt: PromptSchema,
  /** The reveal: everything about the entry, for the user to judge themselves against. */
  entry: EntrySchema,
  tally: TallySchema,
});

const SessionSchema = z.object({
  session: z.object({ cards: z.array(ExerciseCardSchema), requested: z.number() }),
});

const RecordedReviewSchema = z.object({
  review: z.object({ id: z.string(), reviewedAt: z.string() }),
  tally: z.object({
    seenCount: z.number(),
    successCount: z.number(),
    partialCount: z.number(),
    failCount: z.number(),
    lastSeenAt: z.string().nullable(),
    lastGrade: z.enum(GRADES).nullable(),
  }),
});

export type ExerciseCard = z.infer<typeof ExerciseCardSchema>;
export type ExercisePromptView = z.infer<typeof PromptSchema>;

export type SessionRequest = {
  modes: readonly ExerciseMode[];
  kind?: "kana" | "custom";
  size: number;
};

export const fetchSession = (options: SessionRequest) => {
  const query = new URLSearchParams({ size: String(options.size) });
  if (options.modes.length > 0) query.set("modes", options.modes.join(","));
  if (options.kind !== undefined) query.set("kind", options.kind);

  return request(`/api/exercise/session?${query.toString()}`, SessionSchema);
};

export const submitReview = (cardId: string, grade: Grade) =>
  postJson("/api/reviews", RecordedReviewSchema, { cardId, grade });
