import { eq } from "drizzle-orm";
import type { Db } from "./client";
import { users } from "./schema";

/**
 * The single v1 user. A sentinel rather than a UUIDv7 (the one documented exception to ADR 0005)
 * because `getCurrentUser()` must resolve it without a lookup key. When OAuth lands this row gains
 * a real email and the sentinel becomes an ordinary id to remap.
 */
export const LOCAL_USER_ID = "local";

export const ensureLocalUser = (db: Db): void => {
  db.insert(users).values({ id: LOCAL_USER_ID, displayName: "Local" }).onConflictDoNothing().run();
};

export const findUser = (db: Db, id: string) =>
  db.select().from(users).where(eq(users.id, id)).get();
