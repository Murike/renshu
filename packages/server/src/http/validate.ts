import type { Context } from "hono";
import type { z } from "zod";
import { badRequest, malformedJson } from "./errors";

export type Validated<T> = { ok: true; data: T } | { ok: false; response: Response };

/**
 * Reads and validates a JSON body. Centralised because `c.req.json()` throws on malformed input,
 * which would otherwise reach `onError` and become a 500 for what is plainly a bad request.
 */
export const parseBody = async <S extends z.ZodType>(
  c: Context,
  schema: S,
): Promise<Validated<z.infer<S>>> => {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return { ok: false, response: malformedJson(c) };
  }

  const parsed = schema.safeParse(raw);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, response: badRequest(c, parsed.error) };
};

export const parseQuery = <S extends z.ZodType>(c: Context, schema: S): Validated<z.infer<S>> => {
  const parsed = schema.safeParse(c.req.query());
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, response: badRequest(c, parsed.error) };
};
