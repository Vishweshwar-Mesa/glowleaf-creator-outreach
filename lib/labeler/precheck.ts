/**
 * Deterministic pre-checks that run BEFORE (and regardless of) the LLM.
 * Safety-critical paths (opt-out, out-of-brief asks) never depend on model output.
 */
const OPT_OUT =
  /\b(?:(?:do\s*n[o']?t|don'?t|please\s+stop|stop|never)\s+(?:e-?mail(?:ing)?|contact(?:ing)?|messag(?:e|ing)|writ(?:e|ing)\s+to)\s+(?:me|us)\b|unsubscribe|remove\s+me\s+from|take\s+me\s+off|opt(?:ing)?[\s-]?out|leave\s+me\s+alone)/i;

const EXCLUSIVITY =
  /\b(?:exclusiv\w*|non[\s-]?compete|only\s+(?:work|post|partner)\s+with\s+(?:you|glowleaf)|no\s+other\s+(?:skincare\s+|beauty\s+)?brands?|competitor\s+brands?)/i;

const AD_REUSE =
  /\b(?:(?:ad|ads|paid|usage|whitelist\w*|licen[cs]\w*)\s+(?:reuse|usage|rights?|licen[cs]\w*)|whitelist\w*|usage\s+rights?|boost(?:ed|ing)?\s+(?:my|the|this|our)?\s*(?:post|content|reel|video)s?|run\s+(?:it|this|my\s+(?:content|reel|video))\s+as\s+(?:an?\s+)?ads?|repurpos\w*|in[\s-]?perpetuity|perpetual|spark\s+ads?|partnership\s+ads?|re-?use\s+(?:my|the|this)\s+(?:content|reel|video|post)s?|use\s+(?:it|my\s+(?:content|reel|video))\s+(?:in|for)\s+(?:your\s+)?(?:ads?|advertis\w*))/i;

export interface Precheck {
  optOut: boolean;
  outOfBrief: "exclusivity" | "ad_reuse" | null;
}

export function precheck(text: string): Precheck {
  const t = text.normalize("NFKC");
  return {
    optOut: OPT_OUT.test(t),
    outOfBrief: EXCLUSIVITY.test(t) ? "exclusivity" : AD_REUSE.test(t) ? "ad_reuse" : null,
  };
}

/** Strip quoted earlier messages ("> ..." lines and "On ... wrote:" tails) so we label only the new text. */
export function stripQuoted(body: string): string {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const l of lines) {
    if (/^On .+wrote:\s*$/i.test(l.trim()) || /^-{2,}\s*Original Message/i.test(l.trim())) break;
    if (l.trim().startsWith(">")) continue;
    out.push(l);
  }
  return out.join("\n").trim().slice(0, 4000);
}
