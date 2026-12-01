import { randomUUID } from "node:crypto";
import { getConfig } from "@/lib/config";
import { dayStartIso, istDate, monthStartIso } from "@/lib/clock";
import { M } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/outbox";
import { callGemini, GEMINI_MODEL, GEMINI_MODELS, type GeminiRaw } from "@/lib/labeler/gemini";
import { callOpenRouter, OPENROUTER_MODELS } from "@/lib/labeler/openrouter";
import { callGateway, GATEWAY_MODELS, gatewayAvailable } from "@/lib/labeler/gateway";
import { heuristicLabel } from "@/lib/labeler/heuristic";
import { parseLabel, type LabelResult } from "@/lib/labeler/schema";
import { costInr } from "@/lib/pricing";
import { MAX_RETRY_AFTER_MS, PermanentError, RateLimitError, withRetry } from "@/lib/retry";

/** Stop retrying after this long so a slow provider day still ends in an escalation, not a hung request. */
const LABEL_DEADLINE_MS = 120_000;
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
    model: activeProvider()?.model ?? "none (heuristic)",
    labeler: providers().map((p) => p.name).join(" → ") || "heuristic",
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

interface RawLabel extends GeminiRaw {
  model: string;
  costUsd: number | null;
}
export interface Provider {
  name: "gateway" | "gemini" | "openrouter";
  model: string;
  call: (reply: string) => Promise<RawLabel>;
}

/**
 * Every configured route to Gemini 3.8 Flash (→ 3.6 Flash), tried in this order for each reply:
 * Vercel AI Gateway (on Vercel, no key needed) → direct Gemini key → OpenRouter key.
 * Empty list = offline heuristic labeler (local dev, CI evals).
 */
export function providers(): Provider[] {
  const cfg = getConfig();
  if (geminiOverride) {
    const fn = geminiOverride;
    return [{ name: "gemini", model: GEMINI_MODEL, call: async (t) => ({ ...(await fn("test", t)), model: GEMINI_MODEL, costUsd: null }) }];
  }
  const list: Provider[] = [];
  if (gatewayAvailable()) list.push({ name: "gateway", model: GATEWAY_MODELS.join(" → "), call: (t) => callGateway(t) });
  if (cfg.GEMINI_API_KEY) {
    const key = cfg.GEMINI_API_KEY;
    list.push({
      name: "gemini",
      model: GEMINI_MODELS.join(" → "),
      call: async (t) => {
        const r = await callGemini(key, t);
        return { ...r, model: r.model ?? GEMINI_MODEL, costUsd: null };
      },
    });
  }
  if (cfg.OPENROUTER_API_KEY) {
    const key = cfg.OPENROUTER_API_KEY;
    list.push({ name: "openrouter", model: OPENROUTER_MODELS.join(" → "), call: (t) => callOpenRouter(key, t) });
  }
  return list;
}

/** First route in the chain (what the dashboard shows as the labeler). */
export function activeProvider(): Provider | null {
  return providers()[0] ?? null;
}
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
  const chain = providers();
  if (!chain.length) return { ok: true, label: heuristicLabel(text), labeler: "heuristic" };
  const provider = chain[0];

  const before = await costSnapshot(store, ctx.now);
  if (before.killed) {
    await notifyOnce(store, "cost_kill", ctx.manager_email, ctx.now, before.spend_today_inr, cfg.DAILY_COST_KILL_INR);
    return { ok: false, error: "ai_killed", labeler: provider.name };
  }

  const deadline = Date.now() + LABEL_DEADLINE_MS;
  let used: Provider = provider;
  const r = await withRetry(
    async () => {
      // One attempt = each route once, in order. Only if every route fails does the attempt fail.
      let allPermanent = true;
      let lastMsg = "no provider";
      let waitMs = 0;
      for (const p of chain) {
        if (Date.now() > deadline) throw new PermanentError(`labeler deadline passed; last error: ${lastMsg}`);
        try {
          const raw = await p.call(text);
          await log(store, raw.model, raw.inputTokens, raw.outputTokens, raw.costUsd, true, ctx);
          used = p;
          return raw;
        } catch (e) {
          lastMsg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
          if (!(e instanceof PermanentError)) allPermanent = false;
          if (e instanceof RateLimitError) waitMs = Math.max(waitMs, e.retryAfterMs);
          await log(store, p.model, 0, 0, null, false, ctx);
          // Record why (provider error text, truncated; it never contains our key).
          await store.insertEvent({
            id: randomUUID(),
            invitation_id: ctx.invitation_id,
            upload_id: null,
            type: "ai_call_failed",
            detail: { provider: p.name, error: lastMsg },
            created_at: ctx.now.toISOString(),
          });
        }
      }
      if (allPermanent) throw new PermanentError(lastMsg);
      // Rate-limited: wait as asked, unless that would pass the deadline (then give up now and escalate).
      if (waitMs && Date.now() + Math.min(waitMs, MAX_RETRY_AFTER_MS) > deadline) throw new PermanentError(`rate limited past deadline: ${lastMsg}`);
      throw waitMs ? new RateLimitError(lastMsg, waitMs) : new Error(lastMsg);
    },
    { sleep: opts.sleep },
  );

  const after = await costSnapshot(store, ctx.now);
  if (after.killed) await notifyOnce(store, "cost_kill", ctx.manager_email, ctx.now, after.spend_today_inr, cfg.DAILY_COST_KILL_INR);
  else if (after.alert) await notifyOnce(store, "cost_alert", ctx.manager_email, ctx.now, after.spend_today_inr, cfg.DAILY_COST_ALERT_INR);

  const labeler = `${used.name}:${r.value?.model ?? used.model}`;
  if (!r.ok || !r.value) return { ok: false, error: "labeler_failed", labeler };
  return parseLabel(r.value.text, labeler);
}

async function log(store: Store, model: string, input: number, output: number, costUsd: number | null, ok: boolean, ctx: { invitation_id: string; now: Date }) {
  await store.insertAiCall({
    id: randomUUID(),
    model,
    input_tokens: input,
    output_tokens: output,
    cost_inr: costInr(model, input, output, ctx.now, costUsd),
    ok,
    invitation_id: ctx.invitation_id,
    created_at: ctx.now.toISOString(),
  });
}
