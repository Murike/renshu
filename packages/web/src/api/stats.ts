import { EXERCISE_MODES } from "@renshu/shared";
import { z } from "zod";
import { request } from "./client";

const ModeStatsSchema = z.object({
  mode: z.enum(EXERCISE_MODES),
  cards: z.number(),
  seen: z.number(),
  reviews: z.number(),
  successCount: z.number(),
  partialCount: z.number(),
  failCount: z.number(),
});

const StatsSchema = z.object({
  stats: z.object({
    entries: z.object({ total: z.number(), kana: z.number(), custom: z.number() }),
    cards: z.object({ active: z.number(), retired: z.number() }),
    reviews: z.object({
      total: z.number(),
      successCount: z.number(),
      partialCount: z.number(),
      failCount: z.number(),
    }),
    unseen: z.number(),
    byMode: z.array(ModeStatsSchema),
  }),
});

export type Stats = z.infer<typeof StatsSchema>["stats"];
export type ModeStats = z.infer<typeof ModeStatsSchema>;

export const fetchStats = () => request("/api/stats", StatsSchema);
