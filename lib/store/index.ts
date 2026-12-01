import { getConfig } from "@/lib/config";
import { MemoryStore } from "./memory";
import { SupabaseStore } from "./supabase";
import type { Store } from "./types";

export class StorageNotConfiguredError extends Error {}

const g = globalThis as unknown as { __glowleafStore?: Store };

/** Supabase when configured; memory for local/CI. On Vercel without Supabase we refuse (ADR 0002). */
export function getStore(): Store {
  if (g.__glowleafStore) return g.__glowleafStore;
  const cfg = getConfig();
  if (cfg.SUPABASE_URL && cfg.SUPABASE_SERVICE_ROLE_KEY) {
    g.__glowleafStore = new SupabaseStore(cfg.SUPABASE_URL, cfg.SUPABASE_SERVICE_ROLE_KEY, cfg.SUPABASE_SCHEMA);
  } else if (process.env.VERCEL) {
    throw new StorageNotConfiguredError("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set; refusing to run on Vercel with non-durable memory storage.");
  } else {
    g.__glowleafStore = new MemoryStore();
  }
  return g.__glowleafStore;
}

/** Tests only. */
export function setStore(s: Store | undefined) {
  g.__glowleafStore = s;
}

export type { Store };
