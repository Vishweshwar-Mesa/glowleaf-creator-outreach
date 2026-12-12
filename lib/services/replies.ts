import { createHash, randomUUID } from "node:crypto";
import { now as clockNow } from "@/lib/clock";
import { decide } from "@/lib/engine/rules";
import { conditionalYes, isAutoReply, precheck, stripQuoted, topicsIn, withinBrief } from "@/lib/labeler/precheck";
import type { Label } from "@/lib/labeler/schema";
import type { Store } from "@/lib/store/types";
import type { Invitation } from "@/lib/types";
import { isFinal } from "@/lib/types";
import { applyDecision, audit, escalate, mutate } from "./actions";
import { labelReply } from "./cost";
import { runTick } from "./tick";

export interface ReplyInput {
  invite_id?: string;
  subject?: string;
  from?: string;
  body: string;
  message_id?: string;
}

export interface ReplyOutcome {
  httpStatus: number;
  error?: string;
  duplicate?: boolean;
  invite_id?: string;
  status?: Invitation["status"];
  decision?: string;
  labeler?: string;
}

export function resolveInviteId(input: ReplyInput): string | null {
  const direct = input.invite_id?.trim().toUpperCase();
  if (direct) return direct;
  const m = input.subject?.match(/\[(INV-[A-Z0-9-]+)\]/i);
  return m ? m[1].toUpperCase() : null;
}

export async function handleReply(store: Store, input: ReplyInput, opts: { sleep?: (ms: number) => Promise<void> } = {}): Promise<ReplyOutcome> {
  await runTick(store, {}); // lazy tick: close anything already due before handling the reply
  const now = await clockNow(store);
  const inviteId = resolveInviteId(input);
  if (!inviteId) return { httpStatus: 400, error: "invite_id missing (pass invite_id or a subject containing [INV-xxx])" };

  const candidates = await store.findInvitationsByInviteId(inviteId);
  if (!candidates.length) return { httpStatus: 404, error: `unknown invitation ${inviteId}` };
  const from = input.from?.trim().toLowerCase();
  const pool = from ? candidates.filter((c) => c.creator_email === from) : [];
  const list = pool.length ? pool : candidates;
  const inv = list.find((c) => !isFinal(c.status)) ?? list[0];

  const text = stripQuoted(input.body ?? "");
  const dedupe = input.message_id
    ? `msg:${input.message_id}`
    : `v:${inv.id}:${inv.version}:${createHash("sha256").update(text).digest("hex").slice(0, 32)}`;

  if (from && from !== inv.creator_email)
    await audit(store, inv, "reply_sender_mismatch", { from, expected: inv.creator_email }, now);

  // Replies to closed invitations are logged only: no email, ever (NO_RESPONSE / DECLINED are final).
  if (isFinal(inv.status)) {
    const r = await store.insertReply({ id: randomUUID(), dedupe_key: dedupe, invitation_id: inv.id, invite_id: inv.invite_id, from: from ?? null, body: text, label: null, labeler: "none", decision: `ignored:${inv.status}`, created_at: now.toISOString() });
    return { httpStatus: 200, duplicate: r.duplicate, invite_id: inv.invite_id, status: inv.status, decision: `ignored:${inv.status}` };
  }

  // Out-of-office / auto-replies are logged only: not the creator answering, so no label, no email,
  // and last_inbound_at is untouched (the reminder clock keeps running).
  if (isAutoReply(text, input.subject)) {
    const r = await store.insertReply({ id: randomUUID(), dedupe_key: dedupe, invitation_id: inv.id, invite_id: inv.invite_id, from: from ?? null, body: text, label: null, labeler: "precheck", decision: "ignored:auto_reply", created_at: now.toISOString() });
    return { httpStatus: 200, duplicate: r.duplicate, invite_id: inv.invite_id, status: inv.status, decision: "ignored:auto_reply" };
  }

  // Claim the reply first (idempotency) so a retried POST cannot double-act.
  const claim = await store.insertReply({ id: randomUUID(), dedupe_key: dedupe, invitation_id: inv.id, invite_id: inv.invite_id, from: from ?? null, body: text, label: null, labeler: "pending", decision: "pending", created_at: now.toISOString() });
  if (claim.duplicate) {
    const cur = await store.getInvitation(inv.id);
    return { httpStatus: 200, duplicate: true, invite_id: inv.invite_id, status: cur?.status, decision: claim.reply.decision };
  }

  await mutate(store, inv.id, () => ({ last_inbound_at: now.toISOString() }));

  // 1) Deterministic pre-checks (never depend on the LLM).
  // Exclusivity / ad reuse are only out of brief when the invitation's own deliverables don't mention them.
  const covered = topicsIn(`${inv.campaign}\n${inv.deliverables}`);
  const pre = precheck(text, covered);
  let label: Label | null = null;
  let labeler = "precheck";
  let escalateReason: string | null = null;
  if (pre.optOut) label = { intent: "opt_out", fee: null, out_of_brief: false, out_of_brief_topic: null };
  else if (pre.outOfBrief) label = { intent: "out_of_brief", fee: null, out_of_brief: true, out_of_brief_topic: pre.outOfBrief };
  else if (await store.getSetting("automation_halted")) escalateReason = "automation_halted";
  else {
    // 2) LLM labels (G-b). Invalid or failed → escalate.
    const r = await labelReply(store, text, { invitation_id: inv.id, manager_email: inv.manager_email, now }, opts);
    labeler = r.labeler;
    if (r.ok) label = conditionalYes(withinBrief(r.label, covered, text), text);
    else escalateReason = r.error === "ai_killed" ? "ai_killed" : r.error === "labeler_failed" ? "labeler_failed" : "labeler_invalid";
  }

  // 3) Rules engine decides (G-a, G-c, G-g).
  const fresh = (await store.getInvitation(inv.id))!;
  const decision = escalateReason ? ({ action: "escalate", reason: escalateReason } as const) : decide(fresh, label);
  const after = escalateReason
    ? (await escalate(store, inv.id, escalateReason, text, now), await store.getInvitation(inv.id))
    : await applyDecision(store, inv.id, decision, text, now);

  const decisionText = decision.action === "escalate" ? `escalate:${decision.reason}` : decision.action;
  await store.updateReply(claim.reply.id, { label, labeler, decision: decisionText });
  return { httpStatus: 200, invite_id: inv.invite_id, status: after?.status, decision: decisionText, labeler };
}
