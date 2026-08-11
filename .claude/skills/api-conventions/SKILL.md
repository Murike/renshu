---
name: api-conventions
description: Hono route structure, Zod validation, response and error shapes, and the identity seam. Load when adding or changing any HTTP route.
---

# API conventions

## The canonical route

```ts
const ListQuery = z.object({
  kind: z.enum(["kana", "custom"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

app.post("/api/entries", async (c) => {
  const body = await parseBody(c, EntryDraftSchema);
  if (!body.ok) return body.response;

  const entry = createEntry(c.var.db, getCurrentUser(c).id, body.data);
  return c.json({ entry }, 201);
});

app.get("/api/entries", (c) => {
  const query = parseQuery(c, ListQuery);
  if (!query.ok) return query.response;

  return c.json({ entries: listEntries(c.var.db, getCurrentUser(c).id, query.data) });
});
```

Four things are load-bearing:

1. **`parseBody` / `parseQuery`** from `http/validate.ts` — never `safeParse(await c.req.json())`
   directly. `c.req.json()` **throws** on malformed input, and an uncaught throw reaches `onError`
   and becomes a 500 for what is plainly a 400. The helpers also give every route the same error
   body without repeating it.
2. **Schema declared above the handler**, exported when a test or the web client needs it. Query
   params arrive as strings, so they need `z.coerce`.
3. **`getCurrentUser(c)`** for identity. Never read a user id from a body or a query parameter.
4. **Resource-named response key** (`{ entry }`, `{ entries }`, `{ session }`) rather than a bare
   object or array. Adding a sibling field later is then additive instead of breaking.

## Status codes

| Code | When                                                             |
| ---- | ---------------------------------------------------------------- |
| 200  | Read, or update returning the resource                           |
| 201  | Created                                                          |
| 400  | Validation failure                                               |
| 404  | Resource absent, or belongs to another user (do not distinguish) |
| 500  | Unhandled — via `onError`, never thrown by hand                  |

## Error shape

Every error, from validation or from `onError`, has one shape:

```jsonc
{ "error": { "code": "validation_failed", "message": "…", "issues": [/* Zod issues, 400 only */] } }
```

`code` is a stable snake_case string the client may branch on; `message` is for humans and may
change freely.

Every Hono app instance wires `onError`. Unhandled errors are logged with the **raw** error object
(`console.error(err)` — never `err.message`, which throws away the stack) and returned as a generic 500. Expected, handled conditions are logged with `console.warn` and a structured payload.

## PATCH semantics

Shallow merge: **absent key = unchanged, `null` = clear.** Never require the client to resend the
whole resource.

Two traps, both of which were live bugs before being caught by tests:

- **`.partial()` does not give you this.** It makes a field optional, not nullable, so `null` is
  rejected and the field can never be cleared. A patch schema needs `.nullable().optional()` on
  exactly the fields the database allows to be null — see `EntryPatchSchema`.
- **`patch.field ?? current.field` is wrong.** `??` treats `null` as absent, so clearing silently
  becomes a no-op. Merge with an explicit `undefined` check (`merged()` in `db/entries.ts`).

Clearing is `null`, never `""`. An empty string is a validation failure, because storing a blank
translation and having no translation are different states and only one of them is meaningful.

On any write that changes an entry's segments, focus, or translations, **recompute the derived
fields and reconcile the entry's cards** (see the `japanese-content-model` and `exercise-engine`
skills). Derived values are never accepted from the client.

## Identity

`getCurrentUser()` is the only place that answers "who is this". v1 returns the seeded local user;
v2 will read an OAuth session. Any route that reaches around it makes that migration harder for no
gain.
