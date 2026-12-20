import type { D1Database } from "@cloudflare/workers-types";
import { getCloudflareContext } from "@opennextjs/cloudflare";

declare global {
  interface CloudflareEnv { DB: D1Database }
}

// Ordinary Node development uses the existing JSON store. Never write a
// fallback store inside a Worker if its binding is missing or a query fails.
export function usesD1() {
  return process.env.VARDAAN_STORAGE === "d1" || globalThis.navigator?.userAgent === "Cloudflare-Workers";
}

export function database() {
  const db = getCloudflareContext().env.DB;
  if (!db) throw new Error("Missing Cloudflare D1 binding DB for vardaan-db.");
  return db;
}
