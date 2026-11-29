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
