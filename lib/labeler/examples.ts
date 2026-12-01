import type { Label } from "./schema";

/**
 * Feedback loop (Retrieve): past replies the manager corrected, with the label they should have had.
 * Pure keyword retrieval (BM25-style overlap on content words), no embeddings: exact words matter here
 * ("exclusive" vs "exclusivity" are stemmed alike, "yes" vs "no" are not similar at all).
 */
export interface Example {
  text: string;
  intent: Label["intent"];
}

const STOP = new Set(
  "a an and are as at be but by can do for from have hi hello i i'm im is it its me my of on or our so that the this to we will with you your thanks thank regards just".split(" "),
);

export function tokens(text: string): string[] {
  return (text.toLowerCase().normalize("NFKC").match(/[a-z]+|\d[\d,.]*k?/g) ?? [])
    .filter((t) => !STOP.has(t) && t.length > 1)
    // Light stemming: drop a common suffix, then keep a 6-letter stem ("exclusive" ≈ "exclusivity", "posting" ≈ "posts").
    .map((t) => t.replace(/(ing|ed|ity|ive|ly|s)$/, "").slice(0, 6));
}

/** Score = shared distinct content words, weighted by rarity across the pool, normalised by query size. */
export function pickExamples(reply: string, pool: Example[], k = 3, minScore = 0.34): Array<Example & { score: number }> {
  const q = new Set(tokens(reply));
  if (!q.size || !pool.length) return [];
  const docs = pool.map((e) => new Set(tokens(e.text)));
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t: string) => Math.log(1 + pool.length / (df.get(t) ?? 1));
  const qWeight = [...q].reduce((a, t) => a + idf(t), 0);
  return pool
    .map((e, i) => {
      const d = docs[i];
      const shared = [...q].filter((t) => d.has(t)).reduce((a, t) => a + idf(t), 0);
      const union = new Set([...q, ...d]).size;
      return { ...e, score: qWeight ? (shared / qWeight) * Math.min(1, (2 * q.size) / union + 0.25) : 0 };
    })
    .filter((e) => e.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

/** Apply: the examples go before the reply, as untrusted text with the intent the manager chose. */
export function examplesBlock(examples: Example[]): string {
  if (!examples.length) return "";
  return (
    "Past replies a manager relabelled (follow these labels for replies that mean the same thing):\n" +
    examples.map((e) => `<example intent="${e.intent}">\n${e.text.replaceAll("</example>", "").slice(0, 600)}\n</example>`).join("\n") +
    "\n\n"
  );
}
