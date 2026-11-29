import { z } from "zod";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { addCorrection } from "@/lib/services/corrections";

const Body = z.object({ invite_id: z.string().min(1).max(64), correct_status: z.string(), note: z.string().max(1000).optional() });

/** The manager marks an automated outcome as wrong (feeds the G-k correction-rate kill switch). */
export const POST = handle(async (req: Request) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid body", issues: parsed.error.issues }, 400);
  const out = await addCorrection(getStore(), parsed.data);
  return json(out, out.httpStatus);
});
