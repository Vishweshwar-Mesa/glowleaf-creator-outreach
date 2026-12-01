import { describe, expect, it } from "vitest";
import { extractFee, heuristicLabel } from "@/lib/labeler/heuristic";
import { precheck, stripQuoted, withinBrief } from "@/lib/labeler/precheck";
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

import { toLabelerError } from "@/lib/labeler/gemini";
import { PermanentError } from "@/lib/retry";
describe("gemini error mapping (G-h)", () => {
  it("bad key / bad request are permanent; 429 and 5xx retry", () => {
    expect(toLabelerError(Object.assign(new Error("API key not valid"), { status: 400 }))).toBeInstanceOf(PermanentError);
    expect(toLabelerError(Object.assign(new Error("denied"), { status: 403 }))).toBeInstanceOf(PermanentError);
    expect(toLabelerError(Object.assign(new Error("slow down"), { status: 429 }))).not.toBeInstanceOf(PermanentError);
    expect(toLabelerError(Object.assign(new Error("oops"), { status: 503 }))).not.toBeInstanceOf(PermanentError);
  });
});
