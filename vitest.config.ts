import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

// One project per package. `web` needs the Vue plugin and a DOM; per the `testing` skill it covers
// the segment editor's behaviour and nothing about layout.
export default defineConfig({
  test: {
    projects: [
      { test: { name: "shared", root: "./packages/shared", environment: "node" } },
      { test: { name: "server", root: "./packages/server", environment: "node" } },
      {
        plugins: [vue()],
        test: { name: "web", root: "./packages/web", environment: "jsdom" },
      },
    ],
  },
});
