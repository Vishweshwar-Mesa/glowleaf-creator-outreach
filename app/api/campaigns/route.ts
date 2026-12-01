import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { campaignSummaries, createCampaign, NewCampaign } from "@/lib/services/campaigns";

export const maxDuration = 300;

export const GET = handle(async () => {
  await connection();
  return json({ campaigns: await campaignSummaries(getStore()) });
});

/** Create a campaign from creators in the bank (same validation and guardrails as an Excel upload). */
export const POST = handle(async (req: Request) => {
  const parsed = NewCampaign.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, 400);
  const out = await createCampaign(getStore(), parsed.data);
  return json(out, out.httpStatus);
});
