import { getConfig, LIMITS } from "@/lib/config";
import type { Store } from "@/lib/store/types";

const OFFSET_KEY = "clock_offset_min";

/** App time = real time + sandbox offset (offset is only honoured in sandbox mode). */
export async function now(store: Store): Promise<Date> {
  if (getConfig().EMAIL_MODE !== "sandbox") return new Date();
  const off = (await store.getSetting<number>(OFFSET_KEY)) ?? 0;
  return new Date(Date.now() + off * 60000);
}

export async function advance(store: Store, minutes: number): Promise<number> {
  const off = ((await store.getSetting<number>(OFFSET_KEY)) ?? 0) + minutes;
  await store.setSetting(OFFSET_KEY, off);
  return off;
}

/** Start of the business day (IST) containing `d`, as a UTC ISO string. */
export function dayStartIso(d: Date): string {
  const shift = LIMITS.TZ_OFFSET_MIN * 60000;
  const local = new Date(d.getTime() + shift);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - shift).toISOString();
}

export function monthStartIso(d: Date): string {
  const shift = LIMITS.TZ_OFFSET_MIN * 60000;
  const local = new Date(d.getTime() + shift);
  local.setUTCDate(1);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - shift).toISOString();
}

/** Calendar date (YYYY-MM-DD) in IST. */
export const istDate = (d: Date) => new Date(d.getTime() + LIMITS.TZ_OFFSET_MIN * 60000).toISOString().slice(0, 10);
