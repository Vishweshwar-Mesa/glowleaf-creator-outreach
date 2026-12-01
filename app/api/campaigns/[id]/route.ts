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
  const all = await store.listEmails();
  const uploads = new Set(d.invitations.map((i) => i.upload_id));
  // The manager's summary email(s) for the uploads that make up this campaign.
  const summaries = all
    .filter((e) => e.kind === "summary" && e.upload_id && uploads.has(e.upload_id))
    .map((e) => ({ id: e.id, to: e.to, subject: e.subject, body: e.body, created_at: e.created_at }));
  const activity = all
    .filter((e) => e.invitation_id && ids.has(e.invitation_id))
    .slice(-8)
    .reverse()
    .map((e) => ({ id: e.id, kind: e.kind, to: e.to, subject: e.subject, created_at: e.created_at }));
  return json({ ...d, activity, summaries, now: (await clockNow(store)).toISOString(), email_mode: getConfig().EMAIL_MODE });
});
