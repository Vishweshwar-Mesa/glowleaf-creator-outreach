import { PermanentError } from "@/lib/retry";
import { RESPONSE_SCHEMA, SYSTEM_PROMPT, type GeminiRaw } from "./gemini";

/** Gemini via OpenRouter: 3.8 Flash first, 3.6 Flash as OpenRouter-side fallback. */
export const OPENROUTER_MODELS = ["google/gemini-3.8-flash", "google/gemini-3.6-flash"] as const;
const URL = "https://openrouter.ai/api/v1/chat/completions";

export interface OpenRouterRaw extends GeminiRaw {
  model: string;
  costUsd: number | null;
}

type FetchFn = typeof fetch;

/**
 * G-b: only the reply text is sent (inside <reply> tags). No fees, no rules.
 * Output is forced to the label JSON schema; it is still zod-validated by the caller.
 */
export async function callOpenRouter(apiKey: string, reply: string, fetchFn: FetchFn = fetch): Promise<OpenRouterRaw> {
  const res = await fetchFn(URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      "Content-Type": "application/json",
      "X-Title": "Glowleaf Creator Outreach",
    },
    body: JSON.stringify({
      models: OPENROUTER_MODELS,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `<reply>\n${reply.replaceAll("</reply>", "")}\n</reply>` },
      ],
      response_format: { type: "json_schema", json_schema: { name: "reply_label", strict: true, schema: RESPONSE_SCHEMA } },
      temperature: 0,
      max_tokens: 1024,
      reasoning: { effort: "low" },
      usage: { include: true },
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    // 4xx other than 408/429 will not get better on retry (bad key, no credits, bad request).
    const msg = `openrouter ${res.status}: ${text.slice(0, 200)}`;
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) throw new PermanentError(msg);
    throw new Error(msg);
  }
  const body = JSON.parse(text);
  if (body.error) throw new Error(`openrouter: ${JSON.stringify(body.error).slice(0, 200)}`);
  const u = body.usage ?? {};
  return {
    text: body.choices?.[0]?.message?.content ?? "",
    inputTokens: u.prompt_tokens ?? 0,
    outputTokens: u.completion_tokens ?? 0,
    model: body.model ?? OPENROUTER_MODELS[0],
    costUsd: typeof u.cost === "number" ? u.cost : null,
  };
}
