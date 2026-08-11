---
name: api-conventions
description: Hono route structure, Zod validation, response and error shapes, and the identity seam. Load when adding or changing any HTTP route.
---

# API conventions

## The canonical route

```ts
const CreateEntry = z.object({
  segments: SegmentsSchema,
  focusStart: z.number().int().nonnegative(),
  // ...
});

app.post("/api/entries", async (c) => {
  const parsed = CreateEntry.safeParse(await c.req.json());
  if (!parsed.success) return badRequest(c, parsed.error);

  const user = getCurrentUser(c);
  const entry = await createEntry(user.id, parsed.data);
  return c.json({ entry }, 201);
});
```

Four things are load-bearing:

1. **Schema declared above the handler**, exported when a test or the web client needs it.
2. **`safeParse`**, then narrow. Not `parse` in a try/catch — the discriminated union is the point.
3. **`getCurrentUser(c)`** for identity. Never read a user id from the request body.
4. **Resource-named response key** (`{ entry }`, `{ entries }`, `{ card }`) rather than a bare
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

Shallow merge: absent key = unchanged, `null` = clear. Never require the client to resend the whole
resource.

On any write that changes an entry's segments, focus, or translations, **recompute the derived
fields and reconcile the entry's cards** (see the `japanese-content-model` and `exercise-engine`
skills). Derived values are never accepted from the client.

## Identity

`getCurrentUser()` is the only place that answers "who is this". v1 returns the seeded local user;
v2 will read an OAuth session. Any route that reaches around it makes that migration harder for no
gain.
