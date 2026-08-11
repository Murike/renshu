import { z } from "zod";

/** The error shape every route returns — see the `api-conventions` skill. */
const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    issues: z.unknown().optional(),
  }),
});

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: unknown,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

/**
 * Every response is validated against a schema rather than cast. Trusting the server's shape is how
 * a renamed field becomes a blank screen instead of an error.
 */
export const request = async <S extends z.ZodType>(
  path: string,
  schema: S,
  init?: RequestInit,
): Promise<z.infer<S>> => {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });

  if (!response.ok) {
    const parsed = ApiErrorSchema.safeParse(await response.json().catch(() => null));

    throw new ApiRequestError(
      response.status,
      parsed.success ? parsed.data.error.code : "unexpected_error",
      parsed.success ? parsed.data.error.message : `Request failed (${response.status}).`,
      parsed.success ? parsed.data.error.issues : undefined,
    );
  }

  return schema.parse(await response.json());
};

export const postJson = <S extends z.ZodType>(path: string, schema: S, body: unknown) =>
  request(path, schema, { method: "POST", body: JSON.stringify(body) });
