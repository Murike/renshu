import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: {
    // Drizzle Kit runs from this package; the runtime resolves the same file from the workspace
    // root (see `databasePath()` in src/db/client.ts).
    url: process.env["DATABASE_PATH"] ?? "../../data/renshu.db",
  },
});
