import { Hono } from "hono";
import { withCurrentUser, type AppEnv } from "./auth";
import type { Db } from "./db/client";
import { onError } from "./http/errors";
import { entriesRoutes } from "./routes/entries";
import { exerciseRoutes, reviewsRoutes } from "./routes/exercise";
import { kanaRoutes, statsRoutes } from "./routes/reference";

/**
 * Built as a factory taking the database so tests can mount the real app against a temp file
 * without starting a server.
 */
export const createApp = (db: Db) => {
  const app = new Hono<AppEnv>();

  app.onError(onError);
  app.use("/api/*", withCurrentUser(db));

  app.get("/api/health", (c) => c.json({ status: "ok" }));

  app.route("/api/entries", entriesRoutes);
  app.route("/api/exercise", exerciseRoutes);
  app.route("/api/reviews", reviewsRoutes);
  app.route("/api/stats", statsRoutes);
  app.route("/api/kana", kanaRoutes);

  return app;
};
