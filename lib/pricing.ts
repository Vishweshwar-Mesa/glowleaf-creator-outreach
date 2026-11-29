/** Gemini 3.8 Flash list prices (USD per 1M tokens). Source: ai.google.dev pricing, checked 2026-11-29. */
export const USD_TO_INR = 88;
export function geminiPriceUsdPerM(at: Date): { input: number; output: number } {
  return at < new Date("2027-01-01T00:00:00Z") ? { input: 0.75, output: 3.75 } : { input: 1.5, output: 7.5 };
}
export function costInr(inputTokens: number, outputTokens: number, at: Date): number {
  const p = geminiPriceUsdPerM(at);
  const usd = (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
  return Math.round(usd * USD_TO_INR * 10000) / 10000;
}
