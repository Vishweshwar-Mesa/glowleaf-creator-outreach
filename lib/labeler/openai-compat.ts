import { PermanentError } from "@/lib/retry";
import { RESPONSE_SCHEMA, SYSTEM_PROMPT, userContent, type GeminiRaw } from "./gemini";
import type { Example } from "./examples";

export interface ChatRaw extends GeminiRaw {
  model: string;
  costUsd: number | null;
}

export type FetchFn = typeof fetch;

/**
 * One call to an OpenAI-compatible chat endpoint (OpenRouter, Vercel AI Gateway).
 * G-b: only the reply text is sent (inside <reply> tags). No fees, no rules.
 * Output is forced to the label JSON schema; it is still zod-validated by the caller.
 */
export async function callChat(o: {
  name: string;
  url: string;
  token: string;
  model: string;
  extra?: Record<string, unknown>;
  headers?: Record<string, string>;
  reply: string;
  examples?: Example[];
  timeoutMs?: number;
  fetchFn?: FetchFn;
}): Promise<ChatRaw> {
  const res = await (o.fetchFn ?? fetch)(o.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${o.token.trim()}`, "Content-Type": "application/json", ...o.headers },
    body: JSON.stringify({
      model: o.model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent(o.reply, o.examples) },
      ],
      response_format: { type: "json_schema", json_schema: { name: "reply_label", strict: true, schema: RESPONSE_SCHEMA } },
      temperature: 0,
      max_tokens: 1024,
      reasoning: { effort: "low" },
      ...o.extra,
    }),
    signal: o.timeoutMs ? AbortSignal.timeout(o.timeoutMs) : undefined,
  }).catch((e) => {
    throw new Error(`${o.name} error: ${e instanceof Error ? `${e.name} ${e.message}` : String(e)}`.slice(0, 250));
  });
  const text = await res.text();
  if (!res.ok) {
    // 4xx other than 408/429 will not get better on retry (bad key, no credits, bad request).
    const msg = `${o.name} ${res.status}: ${text.slice(0, 200)}`;
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) throw new PermanentError(msg);
    throw new Error(msg);
  }
  const body = JSON.parse(text);
  if (body.error) throw new Error(`${o.name}: ${JSON.stringify(body.error).slice(0, 200)}`);
  const u = body.usage ?? {};
  return {
    text: body.choices?.[0]?.message?.content ?? "",
    inputTokens: u.prompt_tokens ?? 0,
    outputTokens: u.completion_tokens ?? 0,
    model: body.model ?? o.model,
    costUsd: typeof u.cost === "number" ? u.cost : null,
  };
}
