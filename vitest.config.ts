import { defineConfig } from "vitest/config";

// Per-package projects: `shared` and `server` run in node. The web project is added
// alongside the Vue plugin when component tests arrive (step 5).
export default defineConfig({
  test: {
    projects: [
      { test: { name: "shared", root: "./packages/shared", environment: "node" } },
      { test: { name: "server", root: "./packages/server", environment: "node" } },
    ],
  },
});
