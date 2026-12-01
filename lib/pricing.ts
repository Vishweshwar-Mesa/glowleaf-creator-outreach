/** USD per 1M tokens. Sources: ai.google.dev pricing (checked 2026-11-29) and openrouter.ai/api/v1/models (checked 2026-12-01). */
export const USD_TO_INR = 88;

const TABLE: Record<string, { input: number; output: number; until2027?: { input: number; output: number } }> = {
  // Direct Gemini API: introductory price through 2026-12-31.
  "gemini-3.8-flash": { input: 1.5, output: 7.5, until2027: { input: 0.75, output: 3.75 } },
  "gemini-3.6-flash": { input: 1.5, output: 7.5, until2027: { input: 0.75, output: 3.75 } },
  // OpenRouter list prices (used only if OpenRouter does not report the call's cost).
  "google/gemini-3.8-flash": { input: 0.825, output: 4.125 },
  "google/gemini-3.6-flash": { input: 0.75, output: 3.75 },
};

export function priceUsdPerM(model: string, at: Date): { input: number; output: number } {
  const key = Object.keys(TABLE).find((k) => model === k) ?? "google/gemini-3.8-flash";
  const p = TABLE[key];
  return p.until2027 && at < new Date("2027-01-01T00:00:00Z") ? p.until2027 : p;
}

/** Cost in rupees: the provider-reported USD cost when available, else the price table. */
export function costInr(model: string, inputTokens: number, outputTokens: number, at: Date, reportedUsd: number | null = null): number {
  const p = priceUsdPerM(model, at);
  const usd = reportedUsd ?? (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
  return Math.round(usd * USD_TO_INR * 10000) / 10000;
}
