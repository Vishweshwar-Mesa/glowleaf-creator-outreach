import { z } from "zod";
import { getConfig } from "@/lib/config";
import { getStore } from "@/lib/store";
import { handle, json, secretOk } from "@/lib/http";
import { runTick } from "@/lib/services/tick";
import { pollGmail } from "@/lib/services/gmail-inbound";

const Body = z.object({
  advance_minutes: z.number().min(0).max(60 * 24 * 7).optional(),
  clear_halt: z.boolean().optional(),
});

/** Runs due timers. Secured by TICK_SECRET. Sandbox only: advance_minutes fast-forwards the app clock. */
export const POST = handle(async (req: Request) => {
  const cfg = getConfig();
  if (!cfg.TICK_SECRET) return json({ error: "TICK_SECRET is not configured" }, 503);
  if (!secretOk(req, cfg.TICK_SECRET)) return json({ error: "unauthorized" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "invalid body", issues: parsed.error.issues }, 400);
  if (parsed.data.advance_minutes && cfg.EMAIL_MODE !== "sandbox")
    return json({ error: "advance_minutes is only allowed when EMAIL_MODE=sandbox" }, 400);
  const store = getStore();
  if (parsed.data.clear_halt) await store.setSetting("automation_halted", null);
  const tick = await runTick(store, { advanceMinutes: parsed.data.advance_minutes });
  // Live Gmail mode: read creators' replies from the manager's inbox every minute (the cron calls this route).
  const gmail = await pollGmail(store).catch((e) => ({ polled: false, handled: 0, error: e instanceof Error ? e.message.slice(0, 200) : String(e) }));
  return json({ ...tick, gmail });
});
