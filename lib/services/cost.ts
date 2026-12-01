import { randomUUID } from "node:crypto";
import { getConfig } from "@/lib/config";
import { dayStartIso, istDate, monthStartIso } from "@/lib/clock";
import { M } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/outbox";
import { callGemini, GEMINI_MODEL, GEMINI_MODELS, type GeminiRaw } from "@/lib/labeler/gemini";
import { callOpenRouter, OPENROUTER_MODELS } from "@/lib/labeler/openrouter";
import { callGateway, GATEWAY_MODELS, gatewayAvailable } from "@/lib/labeler/gateway";
import { extractFee, heuristicLabel } from "@/lib/labeler/heuristic";
import { pickExamples, type Example } from "@/lib/labeler/examples";
import { correctionExamples } from "./feedback";
import { parseLabel, type LabelResult } from "@/lib/labeler/schema";
import { costInr } from "@/lib/pricing";
import { PermanentError, RateLimitError, withRetry } from "@/lib/retry";

/** Stop retrying after this long so a slow provider day still ends in an escalation, not a hung request. */
const LABEL_DEADLINE_MS = 90_000;
const COOLDOWN_KEY = "labeler_route_cooldown";
/** Offline only: reuse a corrected label when the reply is nearly the same text. */
const STRONG_MATCH = 0.75;
/** Bad key / no card on file / model not offered: try that route again after 15 min. */
const PERMANENT_COOLDOWN_MS = 15 * 60_000;
const MIN_RATE_LIMIT_COOLDOWN_MS = 60_000;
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

type GeminiFn = (apiKey: string, reply: string, examples?: Example[]) => Promise<GeminiRaw>;
let geminiOverride: GeminiFn | undefined;

interface RawLabel extends GeminiRaw {
  model: string;
  costUsd: number | null;
}
export interface Provider {
  name: "gateway" | "gemini" | "openrouter";
  model: string;
  call: (reply: string, examples: Example[]) => Promise<RawLabel>;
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
    return [{ name: "gemini", model: GEMINI_MODEL, call: async (t, ex) => ({ ...(await fn("test", t, ex)), model: GEMINI_MODEL, costUsd: null }) }];
  }
  const list: Provider[] = [];
  if (gatewayAvailable()) list.push({ name: "gateway", model: GATEWAY_MODELS.join(" → "), call: (t, ex) => callGateway(t, undefined, ex) });
  if (cfg.GEMINI_API_KEY) {
    const key = cfg.GEMINI_API_KEY;
    list.push({
      name: "gemini",
      model: GEMINI_MODELS.join(" → "),
      call: async (t, ex) => {
        const r = await callGemini(key, t, ex);
        return { ...r, model: r.model ?? GEMINI_MODEL, costUsd: null };
      },
    });
  }
  if (cfg.OPENROUTER_API_KEY) {
    const key = cfg.OPENROUTER_API_KEY;
    list.push({ name: "openrouter", model: OPENROUTER_MODELS.join(" → "), call: (t, ex) => callOpenRouter(key, t, fetch, ex) });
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
  const all = providers();

  // Feedback loop: Retrieve the manager's most similar past corrections; Apply them as examples.
  const examples = pickExamples(text, await correctionExamples(store));
  if (examples.length)
    await store.insertEvent({
      id: randomUUID(),
      invitation_id: ctx.invitation_id,
      upload_id: null,
      type: "feedback_applied",
      detail: { examples: examples.map((e) => ({ intent: e.intent, score: Math.round(e.score * 100) / 100 })) },
      created_at: ctx.now.toISOString(),
    });
  const fb = examples.length ? `+fb${examples.length}` : "";
  const offline = (labeler: string): LabelResult => {
    // Without a model, a near-identical corrected reply is the best evidence we have.
    const best = examples[0];
    if (best && best.score >= STRONG_MATCH)
      return { ok: true, label: { intent: best.intent, fee: extractFee(text), out_of_brief: best.intent === "out_of_brief", out_of_brief_topic: best.intent === "out_of_brief" ? "other" : null }, labeler: `${labeler}+fb` };
    return { ok: true, label: heuristicLabel(text), labeler };
  };
  if (!all.length) return offline("heuristic");

  const before = await costSnapshot(store, ctx.now);
  if (before.killed) {
    await notifyOnce(store, "cost_kill", ctx.manager_email, ctx.now, before.spend_today_inr, cfg.DAILY_COST_KILL_INR);
    return { ok: false, error: "ai_killed", labeler: all[0].name };
  }

  // Routes that recently said "bad key / no card / out of quota" are skipped until their cooldown ends
  // (real wall-clock time: provider quotas don't follow the sandbox clock).
  const cooldown = (await store.getSetting<Record<string, number>>(COOLDOWN_KEY)) ?? {};
  const chain = all.filter((p) => !(cooldown[p.name] > Date.now()));
  const coolDown = async (name: string, ms: number) => {
    cooldown[name] = Date.now() + ms;
    await store.setSetting(COOLDOWN_KEY, cooldown);
  };

  const deadline = Date.now() + LABEL_DEADLINE_MS;
  let used: Provider | null = null;
  const r = chain.length
    ? await withRetry(
        async () => {
          // One attempt = each available route once, in order. Only if every route fails does the attempt fail.
          let retryable = false;
          let lastMsg = "no provider";
          for (const p of chain) {
            if (cooldown[p.name] > Date.now()) continue;
            if (Date.now() > deadline) throw new PermanentError(`labeler deadline passed; last error: ${lastMsg}`);
            try {
              const raw = await p.call(text, examples);
              await log(store, raw.model, raw.inputTokens, raw.outputTokens, raw.costUsd, true, ctx);
              used = p;
              return raw;
            } catch (e) {
              lastMsg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
              await log(store, p.model, 0, 0, null, false, ctx);
              if (e instanceof PermanentError) await coolDown(p.name, PERMANENT_COOLDOWN_MS);
              else if (e instanceof RateLimitError) await coolDown(p.name, Math.max(e.retryAfterMs, MIN_RATE_LIMIT_COOLDOWN_MS));
              else retryable = true; // 5xx / timeout: worth another attempt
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
          throw retryable ? new Error(lastMsg) : new PermanentError(lastMsg);
        },
        { sleep: opts.sleep },
      )
    : { ok: false as const, value: undefined, error: "all routes cooling down", attempts: 0 };

  const after = await costSnapshot(store, ctx.now);
  if (after.killed) await notifyOnce(store, "cost_kill", ctx.manager_email, ctx.now, after.spend_today_inr, cfg.DAILY_COST_KILL_INR);
  else if (after.alert) await notifyOnce(store, "cost_alert", ctx.manager_email, ctx.now, after.spend_today_inr, cfg.DAILY_COST_ALERT_INR);

  if (r.ok && r.value && used) return parseLabel(r.value.text, `${(used as Provider).name}:${r.value.model}${fb}`);

  // No model reachable (bad key, no card, out of quota, outage): label with the offline rules
  // instead of escalating everything. The rules engine and the fee caps still decide (ADR 0009).
  // A model that answered with invalid output never reaches here: parseLabel's failure escalates.
  await store.insertEvent({
    id: randomUUID(),
    invitation_id: ctx.invitation_id,
    upload_id: null,
    type: "labeler_fallback",
    detail: { reason: r.error ?? "unavailable" },
    created_at: ctx.now.toISOString(),
  });
  return offline("heuristic:fallback");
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
