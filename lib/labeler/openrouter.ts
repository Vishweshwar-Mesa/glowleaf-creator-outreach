import { callChat, type ChatRaw, type FetchFn } from "./openai-compat";
import type { Example } from "./examples";

/** Gemini via OpenRouter: 3.8 Flash first, 3.6 Flash as OpenRouter-side fallback. */
export const OPENROUTER_MODELS = ["google/gemini-3.8-flash", "google/gemini-3.6-flash"] as const;
export type OpenRouterRaw = ChatRaw;

export function callOpenRouter(apiKey: string, reply: string, fetchFn: FetchFn = fetch, examples: Example[] = []): Promise<OpenRouterRaw> {
  return callChat({
    name: "openrouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    token: apiKey,
    model: OPENROUTER_MODELS[0],
    extra: { models: OPENROUTER_MODELS, usage: { include: true } },
    headers: { "X-Title": "Glowleaf Creator Outreach" },
    reply,
    examples,
    fetchFn,
  });
}
