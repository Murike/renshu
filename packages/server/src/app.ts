import { Hono } from "hono";
import { onError } from "./http/errors";

/**
 * Built as a factory so tests can mount an app against a temp database without starting a server.
 */
export const createApp = () => {
  const app = new Hono();

  app.onError(onError);

  app.get("/api/health", (c) => c.json({ status: "ok" }));

  return app;
};
