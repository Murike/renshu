import { deckKana, KANA } from "@renshu/shared";
import { Hono } from "hono";
import { getCurrentUser, type AppEnv } from "../auth";
import { readStats } from "../db/stats";

export const statsRoutes = new Hono<AppEnv>().get("/", (c) =>
  c.json({ stats: readStats(c.var.db, getCurrentUser(c).id) }),
);

/**
 * The kana reference chart. Served from the canonical table rather than the database, because it is
 * reference data — `inDeck` says which rows are seeded as cards.
 */
export const kanaRoutes = new Hono<AppEnv>().get("/", (c) =>
  c.json({ kana: KANA, deckSize: deckKana().length }),
);
