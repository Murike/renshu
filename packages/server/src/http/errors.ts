import type { Context, ErrorHandler } from "hono";
import type { ZodError } from "zod";

/**
 * Every error the API returns has this shape, whether it came from validation or from an
 * unhandled throw. `code` is stable and safe to branch on; `message` is for humans.
 * See the `api-conventions` skill.
 */
export type ApiError = {
  error: {
    code: string;
    message: string;
    issues?: unknown;
  };
};

/** A failure we can describe. Anything else reaches `onError` and becomes a generic 500. */
export class AppError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (c: Context, error: ZodError) =>
  c.json<ApiError>(
    {
      error: {
        code: "validation_failed",
        message: "Request payload is invalid.",
        issues: error.issues,
      },
    },
    400,
  );

export const malformedJson = (c: Context) =>
  c.json<ApiError>(
    { error: { code: "malformed_json", message: "Request body is not valid JSON." } },
    400,
  );

export const notFound = (c: Context, message = "Not found.") =>
  c.json<ApiError>({ error: { code: "not_found", message } }, 404);

/**
 * Unhandled errors are logged with the raw error object — never `err.message`, which discards the
 * stack before anything can read it.
 */
export const onError: ErrorHandler = (err, c) => {
  if (err instanceof AppError) {
    console.warn({ code: err.code, status: err.status, path: c.req.path, message: err.message });
    return c.json<ApiError>({ error: { code: err.code, message: err.message } }, err.status);
  }

  console.error(err);
  return c.json<ApiError>(
    { error: { code: "internal_error", message: "Something went wrong." } },
    500,
  );
};
