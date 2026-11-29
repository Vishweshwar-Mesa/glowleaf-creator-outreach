import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getConfig } from "@/lib/config";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { runTick } from "@/lib/services/tick";

const Body = z.object({
  advance_minutes: z.number().min(0).max(60 * 24 * 7).optional(),
  clear_halt: z.boolean().optional(),
});

function authorized(req: Request, secret: string) {
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "") || req.headers.get("x-tick-secret") || "";
  const a = Buffer.from(got);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Runs due timers. Secured by TICK_SECRET. Sandbox only: advance_minutes fast-forwards the app clock. */
export const POST = handle(async (req: Request) => {
  const cfg = getConfig();
  if (!cfg.TICK_SECRET) return json({ error: "TICK_SECRET is not configured" }, 503);
  if (!authorized(req, cfg.TICK_SECRET)) return json({ error: "unauthorized" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "invalid body", issues: parsed.error.issues }, 400);
  if (parsed.data.advance_minutes && cfg.EMAIL_MODE !== "sandbox")
    return json({ error: "advance_minutes is only allowed when EMAIL_MODE=sandbox" }, 400);
  const store = getStore();
  if (parsed.data.clear_halt) await store.setSetting("automation_halted", null);
  return json(await runTick(store, { advanceMinutes: parsed.data.advance_minutes }));
});
