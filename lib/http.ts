import { timingSafeEqual } from "node:crypto";
import { StorageNotConfiguredError } from "@/lib/store";

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Wrap a handler: storage misconfiguration → 503, anything else → 500 with a short message. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof StorageNotConfiguredError) return json({ error: e.message }, 503);
      console.error(e);
      return json({ error: e instanceof Error ? e.message : "internal error" }, 500);
    }
  };
}

/** Bearer or x-tick-secret header equals the secret (constant-time). */
export function secretOk(req: Request, secret: string) {
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "") || req.headers.get("x-tick-secret") || "";
  const a = Buffer.from(got);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
