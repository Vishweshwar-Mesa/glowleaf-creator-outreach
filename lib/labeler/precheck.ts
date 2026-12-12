import { heuristicLabel } from "./heuristic";
import type { Label } from "./schema";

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

/** The footer says "reply STOP": a reply that is just STOP (or unsubscribe) on its first line is an opt-out. */
const STOP_LINE = /^\s*(?:stop|unsubscribe)\b[\s.!]*$/im;

/**
 * Out-of-office / automatic replies. Only the conventional openers on the subject or the first line count,
 * so a human "I'm on leave till Monday but yes, I'm in" is still read as a reply.
 */
const AUTO_REPLY = /^\s*(?:(?:re|aw|fw):\s*)*(?:automatic\s+reply|auto[\s-]?reply|auto[\s-]?response|autoreply|out\s+of\s+(?:the\s+)?office|ooo)\b/i;

/** True when the subject or the reply's first line is an auto-responder header. Auto-replies never count as the creator answering. */
export function isAutoReply(text: string, subject?: string): boolean {
  const first = text.normalize("NFKC").split("\n").find((l) => l.trim()) ?? "";
  return AUTO_REPLY.test(first) || (!!subject && AUTO_REPLY.test(subject.replace(/\[INV-[A-Z0-9-]+\]\s*/gi, "")));
}

export type BriefTopic = "exclusivity" | "ad_reuse";

export interface Precheck {
  optOut: boolean;
  outOfBrief: BriefTopic | null;
}

/** Topics the text raises (used on replies and on the invitation's own campaign/deliverables). */
export function topicsIn(text: string): BriefTopic[] {
  const t = text.normalize("NFKC");
  const out: BriefTopic[] = [];
  if (EXCLUSIVITY.test(t)) out.push("exclusivity");
  if (AD_REUSE.test(t)) out.push("ad_reuse");
  return out;
}

/**
 * `covered` = topics the brief itself already mentions (from the invitation's deliverables).
 * Only asks the brief does NOT mention are out of brief and go to the manager.
 */
export function precheck(text: string, covered: readonly BriefTopic[] = []): Precheck {
  return {
    optOut: OPT_OUT.test(text.normalize("NFKC")) || STOP_LINE.test(text.split("\n")[0] ?? ""),
    outOfBrief: topicsIn(text).find((x) => !covered.includes(x)) ?? null,
  };
}

/**
 * If the model flags a topic the brief already covers, it is not out of brief; keep the rest of the label.
 * When the model's intent was only "out_of_brief", the creator's actual answer ("Yes, fine with the exclusivity")
 * is read with the deterministic labeler instead of being lost as "unclear".
 */
export function withinBrief(label: Label, covered: readonly BriefTopic[], text?: string): Label {
  const topic = label.out_of_brief_topic;
  if (!(label.out_of_brief || label.intent === "out_of_brief") || !topic || topic === "other" || !covered.includes(topic)) return label;
  const cleared = { ...label, out_of_brief: false, out_of_brief_topic: null };
  if (label.intent !== "out_of_brief") return cleared;
  if (text === undefined) return { ...cleared, intent: "unclear" };
  const h = heuristicLabel(text);
  return { ...cleared, intent: h.intent, fee: label.fee ?? h.fee };
}

/**
 * Terms the brief never offers (payment upfront / in advance, "only if", "as long as", "subject to").
 * Kept narrow so "let me know if you need anything" is not a condition.
 */
const NEW_TERMS =
  /\b(?:only\s+if|as\s+long\s+as|provided\s+(?:that\s+)?(?:you|the|payment|i|we)|on\s+(?:the\s+)?condition|subject\s+to|up-?front|in\s+advance|advance\s+payment)\b/i;
/** "Yes if you pay 20,000": the only condition is the fee, so it is a fee ask. */
const FEE_CONDITION = /\bif\b[^.!?\n]{0,40}\b(?:pay|paid|payment)\b/i;

/**
 * A yes with a condition attached is not a clear yes, so it is never confirmed (deal only on a clear yes).
 * New terms → unclear (one clarification). A condition that is only a fee → a fee ask at that fee.
 */
export function conditionalYes(label: Label, text: string): Label {
  if (label.intent !== "accept") return label;
  const t = text.normalize("NFKC");
  if (NEW_TERMS.test(t)) return { ...label, intent: "unclear" };
  if (FEE_CONDITION.test(t)) return { ...label, intent: label.fee === null ? "unclear" : "fee_request" };
  return label;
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
