import { createHash } from "node:crypto";
import { z } from "zod";
import { now as clockNow } from "@/lib/clock";
import { readJson } from "@/lib/input/parse";
import type { Store } from "@/lib/store/types";
import type { Campaign, Invitation } from "@/lib/types";
import { isFinal } from "@/lib/types";
import { processUpload, type UploadOutcome } from "./upload";

export interface CampaignStats {
  total: number;
  open: number;
  invited: number;
  negotiating: number;
  confirmed: number;
  declined: number;
  no_response: number;
  escalated: number;
  resolved_pct: number;
  committed_inr: number;
  /** Sum of approved max fees for confirmed deals minus what was agreed: money kept inside the approved rates. */
  under_max_inr: number;
  started_at: string | null;
  last_activity_at: string | null;
}

export function campaignStats(invs: Invitation[]): CampaignStats {
  const n = (s: string) => invs.filter((i) => i.status === s).length;
  const confirmed = invs.filter((i) => i.status === "CONFIRMED");
  const resolved = invs.filter((i) => isFinal(i.status)).length;
  const times = invs.flatMap((i) => [i.created_at, i.last_inbound_at, i.last_outbound_at, i.closed_at].filter(Boolean) as string[]).sort();
  return {
    total: invs.length,
    open: invs.length - resolved,
    invited: n("INVITED"),
    negotiating: n("COUNTERED") + n("CLARIFYING"),
    confirmed: confirmed.length,
    declined: n("DECLINED"),
    no_response: n("NO_RESPONSE"),
    escalated: n("ESCALATED"),
    resolved_pct: invs.length ? Math.round((resolved / invs.length) * 100) : 0,
    committed_inr: confirmed.reduce((a, i) => a + (i.agreed_fee ?? 0), 0),
    under_max_inr: confirmed.reduce((a, i) => a + (i.max_fee - (i.agreed_fee ?? 0)), 0),
    started_at: invs.length ? invs.map((i) => i.created_at).sort()[0] : null,
    last_activity_at: times.at(-1) ?? null,
  };
}

export type CampaignPhase = "Collecting replies" | "Needs your decision" | "Locked" | "Not started";
export const phaseOf = (s: CampaignStats): CampaignPhase =>
  !s.total ? "Not started" : s.open > 0 ? "Collecting replies" : s.escalated > 0 ? "Needs your decision" : "Locked";

export async function campaignSummaries(store: Store) {
  const [campaigns, invs] = await Promise.all([store.listCampaigns(), store.listInvitations()]);
  return campaigns.map((c) => {
    const stats = campaignStats(invs.filter((i) => i.campaign_id === c.id));
    return { ...c, stats, phase: phaseOf(stats) };
  });
}

export async function campaignDetail(store: Store, id: string) {
  const c = await store.getCampaign(id);
  if (!c) return null;
  const invitations = await store.listInvitations({ campaign_id: id });
  const stats = campaignStats(invitations);
  return { campaign: c, stats, phase: phaseOf(stats), invitations };
}

/** Next invite IDs in the brief's format (INV-001, INV-002, …), continuing after the highest numeric one. */
export async function nextInviteIds(store: Store, count: number): Promise<string[]> {
  const max = (await store.listInvitations()).reduce((m, i) => {
    const x = /^INV-(\d+)$/.exec(i.invite_id);
    return x ? Math.max(m, Number(x[1])) : m;
  }, 0);
  return Array.from({ length: count }, (_, k) => `INV-${String(max + k + 1).padStart(3, "0")}`);
}

export const NewCampaign = z.object({
  name: z.string().trim().min(3).max(120),
  product: z.string().trim().max(120).default(""),
  deliverables: z.string().trim().min(3).max(500),
  post_deadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "post_deadline must be YYYY-MM-DD"),
  manager_email: z.string().trim().toLowerCase().email(),
  budget_inr: z.number().int().positive().nullable().default(null),
  creator_ids: z.array(z.string().uuid()).min(1).max(100), // the daily capacity check (limitsFor) enforces the real limit
});
export type NewCampaignInput = z.infer<typeof NewCampaign>;

/**
 * Create a campaign from the creator bank (or add creators to an existing one with the same name).
 * It builds the same Creators + Invitations roster an Excel upload would and runs it through processUpload,
 * so every guardrail (validation, opt-outs, daily capacity, outbox gate) applies unchanged.
 */
export async function createCampaign(store: Store, input: NewCampaignInput, opts: { sample?: boolean } = {}): Promise<UploadOutcome & { campaign?: Campaign }> {
  const bank = await store.listCreators();
  const chosen = input.creator_ids.map((id) => bank.find((c) => c.id === id));
  if (chosen.some((c) => !c)) return { httpStatus: 400, duplicate: false, upload: null, errors: ["Unknown creator in the selection."], warnings: [], invitations: [] };

  // Adding to an existing campaign of the same name: skip creators already in it.
  const existing = (await store.listCampaigns()).find((c) => c.name.toLowerCase() === input.name.toLowerCase());
  const already = existing ? new Set((await store.listInvitations({ campaign_id: existing.id })).map((i) => i.creator_ref)) : new Set<string | null>();
  const fresh = chosen.filter((c) => !already.has(c!.id));
  if (!fresh.length) return { httpStatus: 409, duplicate: false, upload: null, errors: ["Every selected creator is already in this campaign."], warnings: [], invitations: [] };

  const ids = await nextInviteIds(store, fresh.length);
  const workbook = readJson({
    Creators: fresh.map((c) => ({ creator_id: c!.code, name: c!.name, email: c!.email, niche: c!.niche, standard_fee: c!.standard_fee, max_fee: c!.max_fee })),
    Invitations: fresh.map((c, k) => ({
      invite_id: ids[k], creator_id: c!.code, campaign: existing?.name ?? input.name, deliverables: input.deliverables, post_deadline: input.post_deadline, manager_email: input.manager_email,
    })),
  });
  const day = (await clockNow(store)).toISOString().slice(0, 10);
  const key = "campaign:" + createHash("sha256").update(JSON.stringify([input.name.toLowerCase(), fresh.map((c) => c!.id).sort(), day])).digest("hex");
  const out = await processUpload(store, { workbook, key, campaign: { product: input.product, budget_inr: input.budget_inr }, sample: opts.sample, source: opts.sample ? "sample" : "manual" });
  const campaign = (await store.listCampaigns()).find((c) => c.name.toLowerCase() === (existing?.name ?? input.name).toLowerCase());
  return { ...out, campaign };
}
