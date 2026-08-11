import { v7 as uuidv7 } from "uuid";

/**
 * UUIDv7: time-sortable like an autoincrement, but collision-free if this data is ever merged into
 * a multi-tenant database (ADR 0005). Generated in the application because SQLite cannot.
 */
export const newId = (): string => uuidv7();
