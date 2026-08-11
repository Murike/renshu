import { describe, expect, it } from "vitest";
import { createApp } from "./app";

describe("createApp", () => {
  it("serves a health check", async () => {
    const res = await createApp().request("/api/health");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("returns the standard error shape for an unknown route", async () => {
    const res = await createApp().request("/api/does-not-exist");

    expect(res.status).toBe(404);
  });
});
