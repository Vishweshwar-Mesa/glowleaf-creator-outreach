import { connection } from "next/server";
import { now as clockNow } from "@/lib/clock";
import { getConfig } from "@/lib/config";
import { getStore } from "@/lib/store";
import { handle, isUuid, json } from "@/lib/http";
import { campaignDetail } from "@/lib/services/campaigns";
import { runTick } from "@/lib/services/tick";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/campaigns/[id]">) => {
  await connection();
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "campaign not found" }, 404);
  const store = getStore();
  await runTick(store, {});
  const d = await campaignDetail(store, id);
  if (!d) return json({ error: "campaign not found" }, 404);
  const ids = new Set(d.invitations.map((i) => i.id));
  const activity = (await store.listEmails())
    .filter((e) => e.invitation_id && ids.has(e.invitation_id))
    .slice(-8)
    .reverse()
    .map((e) => ({ id: e.id, kind: e.kind, to: e.to, subject: e.subject, created_at: e.created_at }));
  return json({ ...d, activity, now: (await clockNow(store)).toISOString(), email_mode: getConfig().EMAIL_MODE });
});
