import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, isUuid, json } from "@/lib/http";
import { summaryLine } from "@/lib/email/templates";
import { runTick } from "@/lib/services/tick";
import { isFinal } from "@/lib/types";

/**
 * The manager's summary lines ("INV-001 | CONFIRMED | 12000") for an upload or a campaign, plus whether every
 * invitation is final and whether the summary email has gone. ?upload_id= or ?campaign_id= (default: latest upload).
 * ?format=text returns just the lines.
 */
export const GET = handle(async (req: Request) => {
  await connection();
  const store = getStore();
  await runTick(store, {});
  const u = new URL(req.url);
  const uploadId = u.searchParams.get("upload_id");
  const campaignId = u.searchParams.get("campaign_id");
  if ((uploadId && !isUuid(uploadId)) || (campaignId && !isUuid(campaignId))) return json({ error: "not found" }, 404);
  const uploads = (await store.listUploads()).filter((x) => x.accepted);
  const target = uploadId ?? (campaignId ? null : uploads.at(-1)?.id ?? null);
  const invs = campaignId ? await store.listInvitations({ campaign_id: campaignId }) : target ? await store.listInvitations({ upload_id: target }) : [];
  if (!invs.length) return json({ error: "no invitations found" }, 404);
  const lines = invs.map((i) => (isFinal(i.status) ? summaryLine(i.invite_id, i.status, i.agreed_fee) : `${i.invite_id} | ${i.status} | -`));
  if (u.searchParams.get("format") === "text") return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  const sent = (await store.listEmails({ upload_id: target ?? invs[0].upload_id })).filter((e) => e.kind === "summary");
  return json({ upload_id: target ?? invs[0].upload_id, all_final: invs.every((i) => isFinal(i.status)), summary_sent: sent.length > 0, summary_subject: sent[0]?.subject ?? null, lines });
});
