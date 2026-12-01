import { z } from "zod";
import { getConfig } from "@/lib/config";
import { getStore } from "@/lib/store";
import { handle, json, secretOk } from "@/lib/http";
import { reviewEvals } from "@/lib/review";

export const maxDuration = 300;

const Body = z.object({ cases: z.array(z.record(z.string(), z.unknown())).min(1).max(300) });

/** Maker-checker: Gemini reviews the eval table against the brief. Secured by TICK_SECRET. */
export const POST = handle(async (req: Request) => {
  const cfg = getConfig();
  if (!cfg.TICK_SECRET) return json({ error: "TICK_SECRET is not configured" }, 503);
  if (!secretOk(req, cfg.TICK_SECRET)) return json({ error: "unauthorized" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "invalid body" }, 400);
  try {
    return json(await reviewEvals(getStore(), parsed.data.cases));
  } catch (e) {
    return json({ error: e instanceof Error ? e.message.slice(0, 300) : "review failed" }, 502);
  }
});
