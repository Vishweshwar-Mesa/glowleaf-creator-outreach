import { getConfig } from "@/lib/config";
import { now as clockNow } from "@/lib/clock";
import type { Store } from "@/lib/store/types";
import { campaignSummaries } from "./campaigns";

/** Everything the Overview page needs in one call (one poll, not five). */
export async function overview(store: Store) {
  const now = await clockNow(store);
  const [campaigns, creators, invs, emails] = await Promise.all([campaignSummaries(store), store.listCreators(), store.listInvitations(), store.listEmails()]);
  const confirmed = invs.filter((i) => i.status === "CONFIRMED");
  const name = new Map(campaigns.map((c) => [c.id, c.name]));
  return {
    now: now.toISOString(),
    email_mode: getConfig().EMAIL_MODE,
    totals: {
      campaigns: campaigns.length,
      active_campaigns: campaigns.filter((c) => c.phase === "Collecting replies").length,
      creators: creators.length,
      creators_in_campaigns: new Set(invs.map((i) => i.creator_ref ?? i.creator_email)).size,
      confirmed: confirmed.length,
      committed_inr: confirmed.reduce((a, i) => a + (i.agreed_fee ?? 0), 0),
      under_max_inr: confirmed.reduce((a, i) => a + (i.max_fee - (i.agreed_fee ?? 0)), 0),
      needs_decision: invs.filter((i) => i.status === "ESCALATED").length,
      in_play: invs.filter((i) => ["INVITED", "COUNTERED", "CLARIFYING"].includes(i.status)).length,
      sample: campaigns.some((c) => c.is_sample) || creators.some((c) => c.is_sample),
    },
    campaigns,
    needs_decision: invs
      .filter((i) => i.status === "ESCALATED")
      .sort((a, b) => (b.closed_at ?? "").localeCompare(a.closed_at ?? ""))
      .slice(0, 6)
      .map((i) => ({ id: i.id, invite_id: i.invite_id, creator_name: i.creator_name, campaign_id: i.campaign_id, campaign: (i.campaign_id && name.get(i.campaign_id)) || i.campaign, reason: i.escalation_reason, at: i.closed_at })),
    activity: emails
      .slice(-8)
      .reverse()
      .map((e) => ({ id: e.id, kind: e.kind, to: e.to, subject: e.subject, created_at: e.created_at })),
  };
}
