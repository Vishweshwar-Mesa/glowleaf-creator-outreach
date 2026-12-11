import { z } from "zod";
import { getConfig } from "@/lib/config";
import { getStore } from "@/lib/store";
import { handle, json, secretOk } from "@/lib/http";
import { seedCostHistory, seedSample } from "@/lib/services/seed";

export const maxDuration = 300;
const Body = z.object({ manager_email: z.string().email().optional(), cost_history: z.boolean().optional(), force: z.boolean().optional() });

/** Load the SAMPLE creator bank and campaigns into an empty database. Secured by TICK_SECRET. */
export const POST = handle(async (req: Request) => {
  const cfg = getConfig();
  if (!cfg.TICK_SECRET) return json({ error: "TICK_SECRET is not configured" }, 503);
  if (!secretOk(req, cfg.TICK_SECRET)) return json({ error: "unauthorized" }, 401);
  const body = Body.safeParse(await req.json().catch(() => ({})));
  const store = getStore();
  if (body.success && body.data.cost_history) {
    // Only the AI-cost trend (for a database that already has campaigns); never twice.
    if ((await store.listAiCalls("2000-01-01")).some((c) => c.is_sample)) return json({ seeded: false, reason: "sample cost history already present" });
    return json({ seeded: true, sample_ai_calls: await seedCostHistory(store) });
  }
  return json(await seedSample(store, body.success ? body.data : {}));
});
