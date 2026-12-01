import { randomUUID } from "node:crypto";
import { NEXT_STATUS, type Decision } from "@/lib/engine/rules";
import { sendEmail } from "@/lib/email/outbox";
import { M, T, type Mail } from "@/lib/email/templates";
import type { Store } from "@/lib/store/types";
import type { EmailKind, Invitation } from "@/lib/types";
import { isFinal } from "@/lib/types";

export async function audit(store: Store, inv: Invitation | null, type: string, detail: Record<string, unknown>, now: Date) {
  await store.insertEvent({
    id: randomUUID(),
    invitation_id: inv?.id ?? null,
    upload_id: inv?.upload_id ?? null,
    type,
    detail,
    created_at: now.toISOString(),
  });
}

/** Optimistic update with up to 3 attempts; `build` sees the fresh row and returns a patch or null (skip). */
export async function mutate(
  store: Store,
  id: string,
  build: (cur: Invitation) => Partial<Invitation> | null,
): Promise<{ before: Invitation; after: Invitation } | null> {
  for (let i = 0; i < 3; i++) {
    const cur = await store.getInvitation(id);
    if (!cur) return null;
    const patch = build(cur);
    if (!patch) return null;
    const after = await store.updateInvitation(id, cur.version, patch);
    if (after) return { before: cur, after };
  }
  throw new Error(`concurrent update conflict on invitation ${id}`);
}

/** Send a creator email; if it cannot be delivered, escalate (G-h: retries happen inside the outbox). */
export async function sendCreator(store: Store, inv: Invitation, kind: EmailKind, mail: Mail, now: Date, keySuffix = kind) {
  const r = await sendEmail(store, {
    idempotencyKey: `${inv.id}:${keySuffix}`,
    kind,
    to: inv.creator_email,
    ...mail,
    upload_id: inv.upload_id,
    invitation: inv,
    now,
  });
  if (!r.ok && r.blocked !== "opted_out") {
    await audit(store, inv, "creator_email_failed", { kind, reason: r.blocked }, now);
    if (kind !== "holding") await escalate(store, inv.id, "send_failed", `(system) ${kind} email could not be sent: ${r.blocked}`, now, false);
  }
  return r;
}

/** ESCALATED: neither agree nor refuse. Holding note to the creator + separate email to the manager. */
export async function escalate(store: Store, id: string, reason: string, excerpt: string, now: Date, notifyCreator = true) {
  const res = await mutate(store, id, (cur) =>
    cur.status === "ESCALATED" ? null : { status: "ESCALATED", escalation_reason: reason, closed_at: now.toISOString() },
  );
  const inv = res?.after ?? (await store.getInvitation(id));
  if (!inv || inv.status !== "ESCALATED") return;
  if (notifyCreator && !inv.opted_out) await sendCreator(store, inv, "holding", T.holding(inv), now);
  await sendEmail(store, {
    idempotencyKey: `${inv.id}:escalation`,
    kind: "escalation",
    to: inv.manager_email,
    ...M.escalation(inv, inv.escalation_reason ?? reason, excerpt),
    upload_id: inv.upload_id,
    invitation: inv,
    now,
  });
  await audit(store, inv, "escalated", { reason }, now);
}

/** Persist a rules-engine decision, then send the matching email. */
export async function applyDecision(store: Store, invId: string, d: Decision, excerpt: string, now: Date) {
  if (d.action === "ignore") return null;
  if (d.action === "escalate") {
    await escalate(store, invId, d.reason, excerpt, now);
    return store.getInvitation(invId);
  }
  const ts = now.toISOString();
  const res = await mutate(store, invId, (cur) => {
    if (isFinal(cur.status)) return null;
    const status = NEXT_STATUS[d.action];
    const p: Partial<Invitation> = { status, last_inbound_at: ts };
    if (isFinal(status)) p.closed_at = ts;
    switch (d.action) {
      case "confirm":
        p.agreed_fee = d.fee;
        break;
      case "counter":
        p.counter_count = cur.counter_count + 1;
        p.offered_fee = d.fee;
        p.last_outbound_at = ts;
        break;
      case "propose":
        p.offered_fee = d.fee;
        p.last_outbound_at = ts;
        break;
      case "clarify":
        p.clarification_count = cur.clarification_count + 1;
        p.last_outbound_at = ts;
        break;
      case "opt_out":
        p.opted_out = true;
        break;
    }
    return p;
  });
  if (!res) return store.getInvitation(invId);
  const inv = res.after;
  switch (d.action) {
    case "confirm":
      await sendCreator(store, inv, "confirm", T.confirm(inv, d.fee), now);
      break;
    case "counter":
      await sendCreator(store, inv, "counter", T.counter(inv, d.fee), now);
      break;
    case "propose":
      await sendCreator(store, inv, "propose", T.propose(inv, d.fee), now);
      break;
    case "clarify":
      await sendCreator(store, inv, "clarify", T.clarify(inv), now);
      break;
    case "decline_over_max":
      await sendCreator(store, inv, "decline", T.declineOverMax(inv), now);
      break;
    case "decline_ack":
      await sendCreator(store, inv, "decline", T.declineAck(inv), now);
      break;
    case "decline_unclear":
      await sendCreator(store, inv, "decline", T.declineUnclear(inv), now);
      break;
    case "opt_out":
      await store.addSuppression(inv.creator_email, `opt-out via ${inv.invite_id}`, ts); // G-d: nothing is sent
      break;
  }
  await audit(store, inv, "decision", { decision: d }, now);
  return store.getInvitation(invId);
}
