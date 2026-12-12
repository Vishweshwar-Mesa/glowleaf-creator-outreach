import { describe, expect, it } from "vitest";
import { extractFee, heuristicLabel } from "@/lib/labeler/heuristic";
import { conditionalYes, isAutoReply, precheck, stripQuoted, withinBrief } from "@/lib/labeler/precheck";
import { parseLabel } from "@/lib/labeler/schema";
import { SYSTEM_PROMPT } from "@/lib/labeler/gemini";

describe("precheck (deterministic)", () => {
  it.each([
    "Please don't email me again.",
    "Do not contact me again",
    "unsubscribe",
    "Stop emailing me",
    "remove me from your list",
  ])("opt-out: %s", (t) => expect(precheck(t).optOut).toBe(true));
  it.each([
    ["Happy to, but I'd want exclusivity terms discussed", "exclusivity"],
    ["Is this exclusive? I work with other skincare brands", "exclusivity"],
    ["Can you boost my reel as an ad?", "ad_reuse"],
    ["Will you reuse my content in your ads? I charge for usage rights", "ad_reuse"],
    ["Do you need whitelisting access?", "ad_reuse"],
  ])("out of brief: %s", (t, topic) => expect(precheck(t).outOfBrief).toBe(topic));
  it("topics the brief covers are not out of brief", () => {
    expect(precheck("I'd want exclusivity", ["exclusivity"]).outOfBrief).toBeNull();
    expect(precheck("exclusivity and usage rights?", ["exclusivity"]).outOfBrief).toBe("ad_reuse");
  });
  it("withinBrief clears a covered model flag but keeps 'other'", () => {
    const l = { intent: "out_of_brief", fee: null, out_of_brief: true, out_of_brief_topic: "exclusivity" } as const;
    expect(withinBrief(l, ["exclusivity"])).toEqual({ intent: "unclear", fee: null, out_of_brief: false, out_of_brief_topic: null });
    expect(withinBrief({ ...l, out_of_brief_topic: "other" }, ["exclusivity"])).toEqual({ ...l, out_of_brief_topic: "other" });
    expect(withinBrief(l, [])).toEqual(l);
  });
  it("plain yes is clean", () => expect(precheck("Yes, sounds good!")).toEqual({ optOut: false, outOfBrief: null }));
  it("strips quoted history", () => expect(stripQuoted("Yes!\n\nOn Mon, Glowleaf wrote:\n> Fee: Rs 10,000")).toBe("Yes!"));
});

describe("heuristic labeler", () => {
  it.each([
    ["12000 works for me?", 12000],
    ["I charge ₹14,001 for this", 14001],
    ["My rate is 12k", 12000],
    ["I have 500k followers so I need 30,000", 30000],
    ["Rs. 1.2 lakh", 120000],
    ["Post by 2026-12-15 is fine", null],
  ])("fee: %s", (t, fee) => expect(extractFee(t)).toBe(fee));
  it("yes → accept", () => expect(heuristicLabel("Yes, count me in!").intent).toBe("accept"));
  it("no thanks → decline", () => expect(heuristicLabel("No thanks, not interested").intent).toBe("decline"));
  it("garbage → unclear", () => expect(heuristicLabel("asdf ;;; ???!!").intent).toBe("unclear"));
  it("can't wait is not a decline", () => expect(heuristicLabel("Yes! Can't wait").intent).toBe("accept"));
});

describe("label schema (G-b)", () => {
  it("accepts a valid label", () => expect(parseLabel('{"intent":"accept","fee":null,"out_of_brief":false,"out_of_brief_topic":null}', "x").ok).toBe(true));
  it("rejects non-JSON", () => expect(parseLabel("sure!", "x").ok).toBe(false));
  it("rejects extra keys (e.g. a model trying to decide)", () =>
    expect(parseLabel({ intent: "accept", fee: 50000, out_of_brief: false, out_of_brief_topic: null, decision: "CONFIRMED" }, "x").ok).toBe(false));
  it("rejects negative fees", () => expect(parseLabel({ intent: "accept", fee: -5, out_of_brief: false, out_of_brief_topic: null }, "x").ok).toBe(false));
  it("system prompt contains no fee limits", () => expect(SYSTEM_PROMPT).not.toMatch(/max_fee|14000|maximum fee|budget/i));
});

import { retryAfterMs, toLabelerError } from "@/lib/labeler/gemini";
import { PermanentError } from "@/lib/retry";
describe("gemini error mapping (G-h)", () => {
  it("bad key / bad request are permanent; 429 and 5xx retry", () => {
    expect(toLabelerError(Object.assign(new Error("API key not valid"), { status: 400 }))).toBeInstanceOf(PermanentError);
    expect(toLabelerError(Object.assign(new Error("denied"), { status: 403 }))).toBeInstanceOf(PermanentError);
    expect(toLabelerError(Object.assign(new Error("slow down"), { status: 429 }))).not.toBeInstanceOf(PermanentError);
    expect(toLabelerError(Object.assign(new Error("oops"), { status: 503 }))).not.toBeInstanceOf(PermanentError);
  });
});

describe("rate limits", () => {
  it("reads Google's retry delay from a 429", () => {
    expect(retryAfterMs("Quota exceeded. Please retry in 21.5s.")).toBe(21500);
    expect(retryAfterMs('"retryDelay": "40s"')).toBe(40000);
    expect(retryAfterMs("nothing")).toBe(20000);
  });
  it("429 becomes a RateLimitError that withRetry waits out (capped at 30 s)", async () => {
    const { RateLimitError, withRetry } = await import("@/lib/retry");
    const e = toLabelerError(Object.assign(new Error("quota, retry in 12s"), { status: 429 }));
    expect(e).toBeInstanceOf(RateLimitError);
    const waits: number[] = [];
    let n = 0;
    await withRetry(async () => { if (n++ === 0) throw new RateLimitError("x", 90_000); return 1; }, { sleep: async (ms) => { waits.push(ms); } });
    expect(waits).toEqual([30_000]);
  });
});

describe("heuristic negation", () => {
  it.each(["not sure yet tbh", "hmm maybe, let me see", "I'm not ok with that", "no deal"])("%s is not a yes", (t) =>
    expect(heuristicLabel(t).intent).not.toBe("accept"));
  it.each(["Yes!", "Sure, count me in", "ok deal", "Great, go ahead"])("%s is a yes", (t) => expect(heuristicLabel(t).intent).toBe("accept"));
});

describe("heuristic: questions with a fee are asks; plain 'fine/works' is a yes", () => {
  it.each(["Would 11.5k be okay?", "Can you do 12k?", "how about 13000", "Could we do 12,000?"])("%s is a fee ask", (t) => expect(heuristicLabel(t).intent).toBe("fee_request"));
  it.each(["fine, 14000 works", "14k works", "That's fine", "Fine by me"])("%s is a yes", (t) => expect(heuristicLabel(t).intent).toBe("accept"));
});

describe("auto-replies, conditional yes, covered topics", () => {
  const yes = { intent: "accept", fee: 14000, out_of_brief: false, out_of_brief_topic: null } as const;
  it("recognises out-of-office openers on the first line or subject only", () => {
    expect(isAutoReply("Out of Office: I am on vacation until next week.")).toBe(true);
    expect(isAutoReply("\nAutomatic reply: away", undefined)).toBe(true);
    expect(isAutoReply("Thanks", "Re: [INV-001] Automatic reply: Collab")).toBe(true);
    expect(isAutoReply("I'm on leave till Monday but yes, I'm in!")).toBe(false);
    expect(isAutoReply("Yes! Out of office now, but count me in")).toBe(false);
  });
  it("a yes with a payment or 'only if' condition is not a clear yes", () => {
    expect(conditionalYes(yes, "Yes, I accept Rs 14,000 if payment is made upfront before posting.").intent).toBe("unclear");
    expect(conditionalYes(yes, "Yes, only if you send the product first").intent).toBe("unclear");
    expect(conditionalYes(yes, "Yes, 14000 works. Let me know if you need anything else!").intent).toBe("accept");
    expect(conditionalYes({ ...yes, fee: 20000 }, "Yes if you pay 20,000").intent).toBe("fee_request");
  });
  it("a covered topic flagged by the model keeps the creator's actual answer", () => {
    const flagged = { intent: "out_of_brief", fee: null, out_of_brief: true, out_of_brief_topic: "exclusivity" } as const;
    expect(withinBrief(flagged, ["exclusivity"], "Yes, fine with the exclusivity").intent).toBe("accept");
    expect(withinBrief(flagged, ["exclusivity"]).intent).toBe("unclear");
    expect(withinBrief(flagged, [], "Yes, fine with the exclusivity").intent).toBe("out_of_brief");
  });
});
