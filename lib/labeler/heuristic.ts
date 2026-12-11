import type { Label } from "./schema";

/** Extract a fee the creator is naming. Ignores audience numbers (followers, views...). */
export function extractFee(text: string): number | null {
  const t = text.toLowerCase().replace(/(\d),(?=\d)/g, "$1");
  const re = /(₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(k|lakh|lac|l\b|thousand)?\s*([a-z]+)?/gi;
  const marked: number[] = [];
  const plain: number[] = [];
  for (const m of t.matchAll(re)) {
    const [, cur, numStr, mult, after] = m;
    if (after && /^(followers?|views?|subs(?:cribers)?|likes?|people|fans|reach|impressions?|m|mn|million|stories|story|reels?|posts?|days?|hours?|mins?|%|percent)$/.test(after)) continue;
    let n = Number(numStr);
    if (mult === "k" || mult === "thousand") n *= 1000;
    else if (mult) n *= 100000;
    n = Math.round(n);
    if (cur) marked.push(n);
    else if (n >= 500 && n <= 10_000_000 && !(n >= 1900 && n <= 2100 && !mult)) plain.push(n);
  }
  if (marked.length) return marked[marked.length - 1];
  return plain.length ? plain[plain.length - 1] : null;
}

const ACCEPT =
  /\b(?:yes|yep|yeah|sure|deal|accept(?:ed)?|agreed?|sounds?\s+good|happy\s+to|count\s+me\s+in|i'?m\s+in|works\s+for\s+me|confirm(?:ed)?|let'?s\s+do\s+(?:it|this)|ok(?:ay)?|perfect|great,?\s+(?:done|go\s+ahead)|go\s+ahead|approve[d]?|(?:that|it|this|\d[\d,.]*k?)\s+works|works\s+(?:fine|great|perfect)|(?:is|that's|thats|it's|its)\s+fine|fine\s+(?:by|with)\s+me|^\s*fine\b)\b/im;
/** "not sure", "not ok", "no deal", "isn't agreed": a yes-word under a negation is never a yes. */
const NEGATED_ACCEPT =
  /\b(?:not|n'?t|never|no)\s+(?:\w+\s+)?(?:yes|sure|deal|agreed?|ok(?:ay)?|confirm(?:ed)?|in|perfect|good|happy)\b|\b(?:maybe|perhaps|might|let\s+me\s+(?:see|think|check))\b/i;
const isAccept = (t: string) => ACCEPT.test(t) && !NEGATED_ACCEPT.test(t);
/** A fee in a question ("Would 11.5k be okay?", "Can you do 12k?") is an ask, never a yes: a deal needs a clear yes. */
const ASKING = /\?\s*$|\b(?:can|could|would|will)\s+(?:you|we|it|that)\b|\bhow\s+about\b|\bwhat\s+about\b/i;
const DECLINE =
  /\b(?:no\s+thanks|no,?\s+thank|not\s+interested|i(?:'ll|\s+will)\s+pass|have\s+to\s+pass|(?:i|we)\s+decline|declin(?:e|ing)\s+(?:this|the)|not\s+for\s+me|can'?t\s+(?:do|make|take)|cannot\s+(?:do|make|take)|won'?t\s+be\s+able|not\s+available|unavailable|not\s+possible)\b/i;
const MORE_MONEY = /\b(?:more|higher|increase|better\s+(?:rate|fee|offer)|raise|bump|negotiat\w*|my\s+(?:rate|fee)|charge|quote)\b/i;

/** Offline labeler used when neither GEMINI_API_KEY nor OPENROUTER_API_KEY is set (local dev, CI evals). */
export function heuristicLabel(text: string): Label {
  const fee = extractFee(text);
  const base = { out_of_brief: false, out_of_brief_topic: null } as const;
  if (fee !== null) return { ...base, intent: isAccept(text) && !MORE_MONEY.test(text) && !ASKING.test(text) ? "accept" : "fee_request", fee };
  if (DECLINE.test(text)) return { ...base, intent: "decline", fee: null };
  if (isAccept(text)) return { ...base, intent: "accept", fee: null };
  if (MORE_MONEY.test(text)) return { ...base, intent: "fee_request", fee: null };
  if (/\?\s*$/.test(text.trim())) return { ...base, intent: "question", fee: null };
  return { ...base, intent: "unclear", fee: null };
}
