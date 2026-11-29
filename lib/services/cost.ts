import { randomUUID } from "node:crypto";
import { getConfig } from "@/lib/config";
import { dayStartIso, istDate, monthStartIso } from "@/lib/clock";
import { M } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/outbox";
import { callGemini, GEMINI_MODEL, type GeminiRaw } from "@/lib/labeler/gemini";
import { heuristicLabel } from "@/lib/labeler/heuristic";
import { parseLabel, type LabelResult } from "@/lib/labeler/schema";
import { costInr } from "@/lib/pricing";
import { withRetry } from "@/lib/retry";
import type { Store } from "@/lib/store/types";
import type { AiCall } from "@/lib/types";

const sum = (calls: AiCall[]) => Math.round(calls.reduce((a, c) => a + c.cost_inr, 0) * 10000) / 10000;

export async function costSnapshot(store: Store, now: Date) {
  const cfg = getConfig();
  const month = await store.listAiCalls(monthStartIso(now));
  const dayStart = dayStartIso(now);
  const today = month.filter((c) => c.created_at >= dayStart);
  const spendToday = sum(today);
  return {
    model: GEMINI_MODEL,
    labeler: cfg.GEMINI_API_KEY ? "gemini" : "heuristic",
    spend_today_inr: spendToday,
    spend_month_inr: sum(month),
    calls_today: today.length,
    calls_month: month.length,
    tokens_today: { input: today.reduce((a, c) => a + c.input_tokens, 0), output: today.reduce((a, c) => a + c.output_tokens, 0) },
    alert_inr: cfg.DAILY_COST_ALERT_INR,
    kill_inr: cfg.DAILY_COST_KILL_INR,
    alert: spendToday >= cfg.DAILY_COST_ALERT_INR,
    killed: spendToday >= cfg.DAILY_COST_KILL_INR,
    month_calls: month,
  };
}

type GeminiFn = (apiKey: string, reply: string) => Promise<GeminiRaw>;
let geminiOverride: GeminiFn | undefined;
/** Tests only. */
export const setGemini = (fn: GeminiFn | undefined) => (geminiOverride = fn);

async function notifyOnce(store: Store, kind: "cost_alert" | "cost_kill", manager: string, now: Date, spent: number, limit: number) {
  const mail = kind === "cost_alert" ? M.costAlert(spent, limit) : M.costKill(spent, limit);
  await sendEmail(store, {
    idempotencyKey: `${kind}:${istDate(now)}:${manager}`,
    kind,
    to: manager,
    ...mail,
    upload_id: null,
    now,
  });
}

/**
 * Label a reply. G-b: only the reply text goes to the model. G-h: retries. G-i: every call logged, kill switch enforced.
 */
export async function labelReply(
  store: Store,
  text: string,
  ctx: { invitation_id: string; manager_email: string; now: Date },
  opts: { sleep?: (ms: number) => Promise<void> } = {},
): Promise<LabelResult> {
  const cfg = getConfig();
  const apiKey = cfg.GEMINI_API_KEY || (geminiOverride ? "test" : "");
  if (!apiKey) return { ok: true, label: heuristicLabel(text), labeler: "heuristic" };

  const before = await costSnapshot(store, ctx.now);
  if (before.killed) {
    await notifyOnce(store, "cost_kill", ctx.manager_email, ctx.now, before.spend_today_inr, cfg.DAILY_COST_KILL_INR);
    return { ok: false, error: "ai_killed", labeler: "gemini" };
  }

  const call = geminiOverride ?? callGemini;
  const r = await withRetry(
    async () => {
      try {
        const raw = await call(apiKey, text);
        await log(store, raw.inputTokens, raw.outputTokens, true, ctx);
        return raw;
      } catch (e) {
        await log(store, 0, 0, false, ctx);
        throw e;
      }
    },
    { sleep: opts.sleep },
  );

  const after = await costSnapshot(store, ctx.now);
  if (after.killed) await notifyOnce(store, "cost_kill", ctx.manager_email, ctx.now, after.spend_today_inr, cfg.DAILY_COST_KILL_INR);
  else if (after.alert) await notifyOnce(store, "cost_alert", ctx.manager_email, ctx.now, after.spend_today_inr, cfg.DAILY_COST_ALERT_INR);

  if (!r.ok || !r.value) return { ok: false, error: "labeler_failed", labeler: "gemini" };
  return parseLabel(r.value.text, "gemini");
}

async function log(store: Store, input: number, output: number, ok: boolean, ctx: { invitation_id: string; now: Date }) {
  await store.insertAiCall({
    id: randomUUID(),
    model: GEMINI_MODEL,
    input_tokens: input,
    output_tokens: output,
    cost_inr: costInr(input, output, ctx.now),
    ok,
    invitation_id: ctx.invitation_id,
    created_at: ctx.now.toISOString(),
  });
}
