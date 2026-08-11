import type { Context, MiddlewareHandler } from "hono";
import type { Db } from "./db/client";
import { ensureLocalUser, LOCAL_USER_ID } from "./db/users";

export type SessionUser = {
  id: string;
};

export type AppEnv = {
  Variables: {
    db: Db;
    user: SessionUser;
  };
};

/**
 * The only place that answers "who is this". v1 resolves the seeded local user; v2 will read an
 * OAuth session here and nothing else needs to change. Routes must never take a user id from a
 * request body or a query parameter.
 */
export const withCurrentUser = (db: Db): MiddlewareHandler<AppEnv> => {
  ensureLocalUser(db);

  return async (c, next) => {
    c.set("db", db);
    c.set("user", { id: LOCAL_USER_ID });
    await next();
  };
};

export const getCurrentUser = (c: Context<AppEnv>): SessionUser => c.var.user;
