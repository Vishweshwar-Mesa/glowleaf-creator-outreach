import { randomUUID } from "node:crypto";
import { LIMITS } from "@/lib/config";
import { now as clockNow } from "@/lib/clock";
import { sendEmail } from "@/lib/email/outbox";
import { M } from "@/lib/email/templates";
import type { Store } from "@/lib/store/types";
import { FINAL_STATUSES, isFinal, type FinalStatus } from "@/lib/types";

const WINDOW_DAYS = 30;

export async function correctionRate(store: Store, now: Date) {
  const since = new Date(now.getTime() - WINDOW_DAYS * 86400000).toISOString();
  const decided = (await store.listInvitations()).filter((i) => isFinal(i.status) && i.closed_at && i.closed_at >= since).length;
  const corrections = new Set((await store.listCorrections(since)).map((c) => c.invitation_id)).size;
  return { decided, corrections, rate: decided ? corrections / decided : 0 };
}

/** G-k: a manager marks a decision as wrong. Above 20% (with at least 5 decisions), automation halts. */
export async function addCorrection(store: Store, input: { invite_id: string; correct_status: string; note?: string }) {
  const now = await clockNow(store);
  if (!(FINAL_STATUSES as readonly string[]).includes(input.correct_status))
    return { httpStatus: 400, error: `correct_status must be one of ${FINAL_STATUSES.join(", ")}` };
  const [inv] = await store.findInvitationsByInviteId(input.invite_id.toUpperCase());
  if (!inv) return { httpStatus: 404, error: "unknown invitation" };
  await store.insertCorrection({
    id: randomUUID(),
    invitation_id: inv.id,
    invite_id: inv.invite_id,
    from_status: inv.status,
    correct_status: input.correct_status as FinalStatus,
    note: (input.note ?? "").slice(0, 1000),
    created_at: now.toISOString(),
  });
  const r = await correctionRate(store, now);
  let halted = !!(await store.getSetting("automation_halted"));
  if (!halted && r.decided >= LIMITS.CORRECTION_MIN_SAMPLE && r.rate > LIMITS.CORRECTION_RATE_KILL) {
    halted = true;
    await store.setSetting("automation_halted", { at: now.toISOString(), rate: r.rate });
    await sendEmail(store, { idempotencyKey: `halt:${now.toISOString()}:${inv.manager_email}`, kind: "halt_notice", to: inv.manager_email, ...M.halt(r.rate), upload_id: inv.upload_id, now });
  }
  return { httpStatus: 201, ...r, halted };
}
