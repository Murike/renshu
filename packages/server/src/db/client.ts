import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { schema } from "./schema";

export type Db = ReturnType<typeof openDatabase>;

/**
 * Walks up to the workspace root, identified by the lockfile that only exists there. npm runs
 * workspace scripts with the package as the working directory, so resolving against `cwd` would put
 * the database in a different place depending on where the command was typed.
 */
export const workspaceRoot = (): string => {
  let directory = import.meta.dirname;

  while (directory !== dirname(directory)) {
    if (existsSync(join(directory, "package-lock.json"))) return directory;
    directory = dirname(directory);
  }

  return process.cwd();
};

/** The local database. Personal content, so `data/` is gitignored. */
export const databasePath = (): string => {
  const configured = process.env["DATABASE_PATH"];
  return configured === undefined
    ? join(workspaceRoot(), "data", "renshu.db")
    : resolve(configured);
};

export const openDatabase = (path: string = databasePath()) => {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });

  const sqlite = new Database(path);

  // SQLite leaves foreign keys off by default, so an unenforced reference would only surface after
  // an export to a database that has always enforced them (ADR 0005).
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("journal_mode = WAL");

  return drizzle(sqlite, { schema, casing: "snake_case" });
};
