import { getConfig, LIMITS } from "@/lib/config";
import { dayStartIso, now as clockNow } from "@/lib/clock";
import type { Store } from "@/lib/store/types";
import { FINAL_STATUSES, isFinal } from "@/lib/types";
import { correctionRate } from "./corrections";
import { costSnapshot } from "./cost";

export async function buildStatus(store: Store) {
  const cfg = getConfig();
  const now = await clockNow(store);
  const today = dayStartIso(now);
  const [uploads, invitations, emailsToday, cost, halted, corr] = await Promise.all([
    store.listUploads(),
    store.listInvitations(),
    store.countEmailsSince(today),
    costSnapshot(store, now),
    store.getSetting("automation_halted"),
    correctionRate(store, now),
  ]);
  const counts = Object.fromEntries([...FINAL_STATUSES, "OPEN"].map((s) => [s, 0])) as Record<string, number>;
  for (const i of invitations) counts[isFinal(i.status) ? i.status : "OPEN"]++;
  return {
    storage: store.kind,
    email_mode: cfg.EMAIL_MODE,
    labeler: cost.labeler,
    model: cost.model,
    commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.APP_COMMIT_SHA || null,
    now: now.toISOString(),
    timers_min: { reminder: cfg.REMINDER_AFTER_MIN, no_response: cfg.NO_RESPONSE_AFTER_MIN, hard_stop: cfg.HARD_STOP_MIN },
    halted,
    corrections: corr,
    today: {
      invitations: invitations.filter((i) => i.created_at >= today).length,
      invitations_warn_above: LIMITS.WARN_INVITATIONS_PER_DAY,
      invitations_max: LIMITS.MAX_INVITATIONS_PER_DAY,
      emails: emailsToday.total,
      email_ceiling: LIMITS.DAILY_EMAIL_CEILING,
    },
    cost: { today_inr: cost.spend_today_inr, month_inr: cost.spend_month_inr, alert: cost.alert, killed: cost.killed },
    counts,
    uploads: uploads.reverse(),
    invitations: invitations
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || a.invite_id.localeCompare(b.invite_id))
      .map((i) => ({
        id: i.id,
        upload_id: i.upload_id,
        invite_id: i.invite_id,
        creator_id: i.creator_id,
        creator_name: i.creator_name,
        creator_email: i.creator_email,
        campaign: i.campaign,
        status: i.status,
        standard_fee: i.standard_fee,
        max_fee: i.max_fee,
        offered_fee: i.offered_fee,
        agreed_fee: i.agreed_fee,
        counter_count: i.counter_count,
        clarification_count: i.clarification_count,
        reminder_count: i.reminder_count,
        escalation_reason: i.escalation_reason,
        created_at: i.created_at,
        closed_at: i.closed_at,
      })),
  };
}
