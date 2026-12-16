import { getDb, resetDbForTests } from "./client";
import { ensureRollingTripWindow, ensureSeeded } from "./seed";
import type { DatabaseSync } from "node:sqlite";

let seededPath: string | null = null;

/**
 * Returns the initialized and seeded application database handle.
 */
export function getAppDb(customPath?: string): DatabaseSync {
  const db = getDb(customPath);
  const resolved = customPath ?? process.env.SQLITE_PATH ?? "default";
  if (seededPath !== resolved) {
    ensureSeeded(db);
    ensureRollingTripWindow(db);
    seededPath = resolved;
  }
  return db;
}

export function resetAppDbForTests(): void {
  seededPath = null;
  resetDbForTests();
}
