import { gatewayAvailable } from "@/lib/labeler/gateway";
import { getConfig, LIMITS } from "@/lib/config";
import { dayStartIso, now as clockNow } from "@/lib/clock";
import type { Store } from "@/lib/store/types";
import { FINAL_STATUSES, isFinal } from "@/lib/types";
import { correctionRate } from "./corrections";
import { costSnapshot } from "./cost";
import { correctionExamples } from "./feedback";

export async function buildStatus(store: Store) {
  const cfg = getConfig();
  const now = await clockNow(store);
  const today = dayStartIso(now);
  const [uploads, invitations, emailsToday, cost, halted, corr, examples, events] = await Promise.all([
    store.listUploads(),
    store.listInvitations(),
    store.countEmailsSince(today),
    costSnapshot(store, now),
    store.getSetting("automation_halted"),
    correctionRate(store, now),
    correctionExamples(store),
    store.listEvents(),
  ]);
  const todayEvents = events.filter((e) => e.created_at >= today);
  const counts = Object.fromEntries([...FINAL_STATUSES, "OPEN"].map((s) => [s, 0])) as Record<string, number>;
  for (const i of invitations) counts[isFinal(i.status) ? i.status : "OPEN"]++;
  return {
    storage: store.kind,
    email_mode: cfg.EMAIL_MODE,
    labeler: cost.labeler,
    model: cost.model,
    commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.APP_COMMIT_SHA || null,
    now: now.toISOString(),
    // Key diagnostics: booleans only, never values (Sensitive env vars cannot be read back from Vercel).
    keys: keyDiagnostics(cfg),
    timers_min: { reminder: cfg.REMINDER_AFTER_MIN, no_response: cfg.NO_RESPONSE_AFTER_MIN, hard_stop: cfg.HARD_STOP_MIN },
    halted,
    corrections: corr,
    // Feedback loop, one number per step (Signal → Capture/Store → Retrieve/Apply), plus labeler health.
    feedback: {
      corrections_30d: corr.corrections,
      examples_stored: examples.length,
      replies_with_examples_today: todayEvents.filter((e) => e.type === "feedback_applied").length,
      fallback_labels_today: todayEvents.filter((e) => e.type === "labeler_fallback").length,
      correction_rate: corr.rate,
      halt_above: LIMITS.CORRECTION_RATE_KILL,
    },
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

function keyDiagnostics(cfg: ReturnType<typeof getConfig>) {
  const check = (v: string | undefined, prefix: string) => ({ set: !!v, prefix_ok: !!v && v.trim().startsWith(prefix), trimmed: !!v && v === v.trim() });
  return {
    gateway: { available: gatewayAvailable(), api_key: !!process.env.AI_GATEWAY_API_KEY },
    openrouter: check(cfg.OPENROUTER_API_KEY, "sk-or-"),
    gemini: check(cfg.GEMINI_API_KEY, "AIza"),
    resend: check(cfg.RESEND_API_KEY, "re_"),
    resend_from: { set: !!cfg.RESEND_FROM },
    resend_reply_to: { set: !!cfg.RESEND_REPLY_TO },
    resend_webhook_secret: { set: !!cfg.RESEND_WEBHOOK_SECRET },
    supabase: { set: !!cfg.SUPABASE_URL && !!cfg.SUPABASE_SERVICE_ROLE_KEY },
    tick_secret: { set: !!cfg.TICK_SECRET },
  };
}
