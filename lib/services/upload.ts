import { createHash, randomUUID } from "node:crypto";
import { getConfig, LIMITS } from "@/lib/config";
import { dayStartIso, now as clockNow } from "@/lib/clock";
import { isReservedAddress, sendEmail } from "@/lib/email/outbox";
import { M, T } from "@/lib/email/templates";
import { validateWorkbook, type RawWorkbook } from "@/lib/input/parse";
import type { Store } from "@/lib/store/types";
import type { Campaign, Creator, Invitation, Upload } from "@/lib/types";
import { audit, mutate, sendCreator } from "./actions";

export const contentKey = (bytes: Uint8Array | string) => "sha256:" + createHash("sha256").update(bytes).digest("hex");

export interface UploadOutcome {
  httpStatus: number;
  duplicate: boolean;
  upload: Upload | null;
  errors: string[];
  warnings: string[];
  invitations: Pick<Invitation, "invite_id" | "status" | "creator_name">[];
}

async function notifyManagers(store: Store, upload: Upload, managers: string[], mail: { subject: string; body: string }, tag: string, now: Date) {
  for (const m of managers)
    await sendEmail(store, { idempotencyKey: `${tag}:${upload.id}:${m}`, kind: tag === "capacity" ? "capacity_notice" : "validation_error", to: m, ...mail, upload_id: upload.id, now });
}

/**
 * G-e: validate fully before any creator email. G-f: idempotency key (header or content hash).
 * G-j: capacity limits per IST day. G-k: refuse while automation is halted.
 */
export async function processUpload(
  store: Store,
  input: {
    workbook: RawWorkbook | null;
    readError?: string;
    key: string;
    /** Extra campaign details when the campaign is created in the app (an Excel roster has none). */
    campaign?: { product?: string; budget_inr?: number | null };
    /** Marks the creators and campaign as sample data (seeded examples). */
    sample?: boolean;
    source?: Creator["source"];
  },
): Promise<UploadOutcome> {
  const now = await clockNow(store);
  const ts = now.toISOString();

  const prior = await store.findUploadByKey(input.key);
  if (prior) return duplicateOutcome(store, prior);

  const halted = await store.getSetting<{ rate: number }>("automation_halted");
  if (halted) {
    return { httpStatus: 423, duplicate: false, upload: null, errors: ["Automation is halted (correction rate above 20%). Clear the halt after review."], warnings: [], invitations: [] };
  }

  const parsed = input.workbook
    ? validateWorkbook(input.workbook)
    : { ok: false, creators: [], invitations: [], errors: [input.readError ?? "Could not read the file."], managerEmails: [] };

  const base: Upload = {
    id: randomUUID(),
    idempotency_key: input.key,
    created_at: ts,
    accepted: false,
    errors: parsed.errors,
    warnings: [],
    manager_emails: parsed.managerEmails,
    invitation_count: parsed.invitations.length,
    summary_sent_at: null,
  };

  // Capacity (G-j). The limit protects the email provider's quota (Resend: 100 emails/day), so it counts only
  // invitations that will really be emailed: in live mode, real addresses (not sample data, not reserved test
  // domains); refusal above the max applies in live mode only. In sandbox nothing is sent: warn, never refuse.
  if (parsed.ok) {
    const live = getConfig().EMAIL_MODE === "live";
    const today = dayStartIso(now);
    const sample = new Set((await store.listCreators()).filter((c) => c.is_sample).map((c) => c.id));
    const counts = (email: string, ref: string | null) => !(ref && sample.has(ref)) && !(live && isReservedAddress(email));
    const already = (await store.listInvitations()).filter((i) => i.created_at >= today && counts(i.creator_email, i.creator_ref)).length;
    const emailOf = new Map(parsed.creators.map((c) => [c.creator_id, c.email]));
    const incoming = input.sample ? 0 : parsed.invitations.filter((r) => counts(emailOf.get(r.creator_id) ?? "", null)).length;
    const total = already + incoming;
    if (live && total > LIMITS.MAX_INVITATIONS_PER_DAY) {
      base.errors = [
        `Daily capacity exceeded: ${total} invitations today (limit ${LIMITS.MAX_INVITATIONS_PER_DAY}; the email provider allows 100 emails/day). Nothing was sent. Split the campaign across days.`,
      ];
    } else if (total > LIMITS.WARN_INVITATIONS_PER_DAY) {
      base.warnings.push(
        `High volume: ${total} invitations today (warning above ${LIMITS.WARN_INVITATIONS_PER_DAY}${live ? "" : `; in live mode more than ${LIMITS.MAX_INVITATIONS_PER_DAY} would be refused`}).`,
      );
    }
  }

  if (base.errors.length) {
    const ins = await store.insertUpload(base);
    if (ins.duplicate) return duplicateOutcome(store, ins.upload);
    await notifyManagers(store, base, base.manager_emails, M.validation(base.errors), "validation", now);
    await audit(store, null, "upload_rejected", { upload_id: base.id, errors: base.errors }, now);
    if (!base.manager_emails.length) base.warnings.push("No valid manager_email found in the file, so no one could be emailed about this rejection.");
    return { httpStatus: 422, duplicate: false, upload: base, errors: base.errors, warnings: base.warnings, invitations: [] };
  }

  base.accepted = true;
  const ins = await store.insertUpload(base);
  if (ins.duplicate) return duplicateOutcome(store, ins.upload);

  // Creator bank: every creator in an accepted file is added (or merged by email).
  const bank = new Map<string, Creator>();
  for (const c of parsed.creators)
    bank.set(
      c.creator_id,
      await store.upsertCreator({
        id: randomUUID(), code: c.creator_id, name: c.name, email: c.email, niche: c.niche, city: "", platform: "", handle: "", followers: null,
        standard_fee: c.standard_fee, max_fee: c.max_fee, tags: [], notes: "", source: input.source ?? "roster", is_sample: !!input.sample, created_at: ts, updated_at: ts,
      }),
    );
  // Campaigns: one per distinct campaign name (found by name, else created from the first row).
  const campaigns = new Map<string, Campaign>();
  for (const row of parsed.invitations)
    if (!campaigns.has(row.campaign.toLowerCase()))
      campaigns.set(
        row.campaign.toLowerCase(),
        await store.upsertCampaign({
          id: randomUUID(), name: row.campaign, product: input.campaign?.product ?? "", deliverables: row.deliverables, post_deadline: row.post_deadline,
          manager_email: row.manager_email, budget_inr: input.campaign?.budget_inr ?? null, is_sample: !!input.sample, created_at: ts,
        }),
      );

  const creators = new Map(parsed.creators.map((c) => [c.creator_id, c]));
  const invitations: Invitation[] = [];
  for (const row of parsed.invitations) {
    const c = creators.get(row.creator_id)!;
    const suppressed = await store.isSuppressed(c.email);
    invitations.push({
      id: randomUUID(),
      upload_id: base.id,
      campaign_id: campaigns.get(row.campaign.toLowerCase())!.id,
      creator_ref: bank.get(row.creator_id)!.id,
      ...row,
      creator_name: c.name,
      creator_email: c.email,
      niche: c.niche,
      standard_fee: c.standard_fee,
      max_fee: c.max_fee,
      status: suppressed ? "DECLINED" : "INVITED",
      offered_fee: c.standard_fee,
      agreed_fee: null,
      counter_count: 0,
      clarification_count: 0,
      reminder_count: 0,
      opted_out: suppressed,
      escalation_reason: null,
      last_outbound_at: null,
      last_inbound_at: null,
      created_at: ts,
      closed_at: suppressed ? ts : null,
      version: 0,
    });
    if (suppressed) base.warnings.push(`${row.invite_id}: ${c.email} opted out earlier; not contacted (DECLINED).`);
  }
  await store.insertInvitations(invitations);

  for (const inv of invitations) {
    if (inv.status !== "INVITED") continue;
    const r = await sendCreator(store, inv, "invite", T.invite(inv), now);
    if (r.ok) await mutate(store, inv.id, (cur) => (cur.last_outbound_at ? null : { last_outbound_at: ts }));
  }
  if (base.warnings.some((w) => w.startsWith("High volume")))
    await notifyManagers(store, base, base.manager_emails, M.capacity(base.invitation_count), "capacity", now);
  await store.updateUpload(base.id, { warnings: base.warnings });
  await audit(store, null, "upload_accepted", { upload_id: base.id, invitations: invitations.length }, now);

  const final = await store.listInvitations({ upload_id: base.id });
  return {
    httpStatus: 201,
    duplicate: false,
    upload: { ...base },
    errors: [],
    warnings: base.warnings,
    invitations: final.map((i) => ({ invite_id: i.invite_id, status: i.status, creator_name: i.creator_name })),
  };
}

async function duplicateOutcome(store: Store, u: Upload): Promise<UploadOutcome> {
  const invs = await store.listInvitations({ upload_id: u.id });
  return {
    httpStatus: 200,
    duplicate: true,
    upload: u,
    errors: u.errors,
    warnings: [...u.warnings, "Duplicate upload: this file was already processed; nothing was sent again."],
    invitations: invs.map((i) => ({ invite_id: i.invite_id, status: i.status, creator_name: i.creator_name })),
  };
}
