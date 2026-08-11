import { EXERCISE_MODES, GRADES } from "@renshu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { getCurrentUser, type AppEnv } from "../auth";
import { buildSession, findCardForUser } from "../db/exercise";
import { recordReview, storedTally } from "../db/reviews";
import { notFound } from "../http/errors";
import { parseBody, parseQuery } from "../http/validate";

const DEFAULT_SESSION_SIZE = 12;

const SessionQuery = z.object({
  modes: z
    .string()
    .optional()
    .transform((value) => (value === undefined ? undefined : value.split(",")))
    .pipe(z.array(z.enum(EXERCISE_MODES)).min(1).optional()),
  kind: z.enum(["kana", "custom"]).optional(),
  tag: z.string().min(1).optional(),
  size: z.coerce.number().int().min(1).max(100).default(DEFAULT_SESSION_SIZE),
});

const ReviewBody = z.object({
  cardId: z.string().min(1),
  grade: z.enum(GRADES),
});

/**
 * A session is a batch rather than one card per request: "no repeats until the others have been
 * shown" belongs with `sampleWeighted`, and the alternatives are client-supplied exclusions on every
 * request or server-side session state.
 */
export const exerciseRoutes = new Hono<AppEnv>().get("/session", (c) => {
  const query = parseQuery(c, SessionQuery);
  if (!query.ok) return query.response;

  const cards = buildSession(c.var.db, getCurrentUser(c).id, query.data);

  return c.json({ session: { cards, requested: query.data.size } });
});

export const reviewsRoutes = new Hono<AppEnv>().post("/", async (c) => {
  const body = await parseBody(c, ReviewBody);
  if (!body.ok) return body.response;

  // 404 rather than 403 for a card belonging to someone else: do not confirm that it exists.
  const owned = findCardForUser(c.var.db, getCurrentUser(c).id, body.data.cardId);
  if (owned === undefined) return notFound(c, "No such card.");

  const recorded = recordReview(c.var.db, body.data.cardId, body.data.grade);

  return c.json({ review: recorded, tally: storedTally(c.var.db, body.data.cardId) }, 201);
});
