import { z } from "zod";
import { getConfig } from "@/lib/config";
import { getStore } from "@/lib/store";
import { handle, json, secretOk } from "@/lib/http";
import { seedSample } from "@/lib/services/seed";

export const maxDuration = 300;
const Body = z.object({ manager_email: z.string().email().optional() });

/** Load the SAMPLE creator bank and campaigns into an empty database. Secured by TICK_SECRET. */
export const POST = handle(async (req: Request) => {
  const cfg = getConfig();
  if (!cfg.TICK_SECRET) return json({ error: "TICK_SECRET is not configured" }, 503);
  if (!secretOk(req, cfg.TICK_SECRET)) return json({ error: "unauthorized" }, 401);
  const body = Body.safeParse(await req.json().catch(() => ({})));
  return json(await seedSample(getStore(), body.success ? body.data : {}));
});
