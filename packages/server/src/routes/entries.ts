import {
  deriveContent,
  EntryDraftSchema,
  EntryPatchSchema,
  PreviewRequestSchema,
} from "@renshu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { getCurrentUser, type AppEnv } from "../auth";
import { createEntry, deleteEntry, findEntry, listEntries, updateEntry } from "../db/entries";
import { AppError, notFound } from "../http/errors";
import { parseBody, parseQuery } from "../http/validate";

const ListQuery = z.object({
  kind: z.enum(["kana", "custom"]).optional(),
  search: z.string().min(1).optional(),
  tag: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const entriesRoutes = new Hono<AppEnv>()
  /**
   * Derives what the register preview shows, without persisting. The browser calls this so the
   * preview and the eventual stored row are produced by the same code.
   */
  .post("/preview", async (c) => {
    const body = await parseBody(c, PreviewRequestSchema);
    if (!body.ok) return body.response;

    return c.json({ preview: deriveContent(body.data.segments, body.data.focus) });
  })

  .get("/", (c) => {
    const query = parseQuery(c, ListQuery);
    if (!query.ok) return query.response;

    return c.json({ entries: listEntries(c.var.db, getCurrentUser(c).id, query.data) });
  })

  .post("/", async (c) => {
    const body = await parseBody(c, EntryDraftSchema);
    if (!body.ok) return body.response;

    const written = createEntry(c.var.db, getCurrentUser(c).id, body.data);

    return c.json({ entry: written.entry, cards: written.cards, warnings: written.warnings }, 201);
  })

  .get("/:id", (c) => {
    const entry = findEntry(c.var.db, getCurrentUser(c).id, c.req.param("id"));
    if (entry === undefined) return notFound(c, "No such entry.");

    return c.json({ entry });
  })

  .patch("/:id", async (c) => {
    const body = await parseBody(c, EntryPatchSchema);
    if (!body.ok) return body.response;

    const result = updateEntry(c.var.db, getCurrentUser(c).id, c.req.param("id"), body.data);

    if ("problem" in result) {
      if (result.problem === "not_found") return notFound(c, "No such entry.");
      throw new AppError(400, "invalid_focus", result.problem);
    }

    return c.json({ entry: result.entry, cards: result.cards, warnings: result.warnings });
  })

  .delete("/:id", (c) => {
    const deleted = deleteEntry(c.var.db, getCurrentUser(c).id, c.req.param("id"));
    if (!deleted) return notFound(c, "No such entry.");

    return c.body(null, 204);
  });
