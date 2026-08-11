import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { databasePath, openDatabase } from "./db/client";

const port = Number(process.env["PORT"] ?? 3000);
const path = databasePath();

serve({ fetch: createApp(openDatabase(path)).fetch, port }, (info) => {
  console.log(`renshu server listening on http://localhost:${info.port} (database: ${path})`);
});
