import { describe, expect, it } from "vitest";
import { decide, type NegotiationState } from "@/lib/engine/rules";
import type { Label } from "@/lib/labeler/schema";

const s = (o: Partial<NegotiationState> = {}): NegotiationState => ({
  status: "INVITED", offered_fee: 10000, standard_fee: 10000, max_fee: 14000, counter_count: 0, clarification_count: 0, ...o,
});
const L = (intent: Label["intent"], fee: number | null = null, extra: Partial<Label> = {}): Label => ({
  intent, fee, out_of_brief: false, out_of_brief_topic: null, ...extra,
});

describe("rules engine", () => {
  it("accept at standard → confirm standard", () => expect(decide(s(), L("accept"))).toEqual({ action: "confirm", fee: 10000 }));
  it("ask 12000 → propose 12000, not a deal yet", () => expect(decide(s(), L("fee_request", 12000))).toEqual({ action: "propose", fee: 12000 }));
  it("ask exactly max → propose max", () => expect(decide(s(), L("fee_request", 14000))).toEqual({ action: "propose", fee: 14000 }));
  it("clear yes naming a fee within max → confirm at that fee", () => expect(decide(s(), L("accept", 12000))).toEqual({ action: "confirm", fee: 12000 }));
  it("after a proposal, yes → confirm the proposed fee", () =>
    expect(decide(s({ status: "COUNTERED", offered_fee: 12000 }), L("accept"))).toEqual({ action: "confirm", fee: 12000 }));
  it("after a proposal, a different higher ask within max is unclear (no second proposal)", () =>
    expect(decide(s({ status: "COUNTERED", offered_fee: 12000 }), L("fee_request", 13000))).toEqual({ action: "clarify" }));
  it("after a proposal, an ask above max → one counter at max", () =>
    expect(decide(s({ status: "COUNTERED", offered_fee: 12000 }), L("fee_request", 20000))).toEqual({ action: "counter", fee: 14000 }));
  it("ask equal to the standard offer is not a yes → clarify", () => expect(decide(s(), L("fee_request", 10000))).toEqual({ action: "clarify" }));
  it("ask max+1 → one counter at max", () => expect(decide(s(), L("fee_request", 14001))).toEqual({ action: "counter", fee: 14000 }));
  it("accept naming a higher fee is treated as an ask", () => expect(decide(s(), L("accept", 30000))).toEqual({ action: "counter", fee: 14000 }));
  it("after counter, accept → confirm max", () =>
    expect(decide(s({ status: "COUNTERED", offered_fee: 14000, counter_count: 1 }), L("accept"))).toEqual({ action: "confirm", fee: 14000 }));
  it("after counter, still above max → decline (never a second counter)", () =>
    expect(decide(s({ status: "COUNTERED", offered_fee: 14000, counter_count: 1 }), L("fee_request", 15000))).toEqual({ action: "decline_over_max" }));
  it("after counter, a lower ask → propose it back (never confirmed on the ask alone)", () =>
    expect(decide(s({ status: "COUNTERED", offered_fee: 14000, counter_count: 1 }), L("fee_request", 13500))).toEqual({ action: "propose", fee: 13500 }));
  it("unclear → clarify, then decline", () => {
    expect(decide(s(), L("unclear"))).toEqual({ action: "clarify" });
    expect(decide(s({ status: "CLARIFYING", clarification_count: 1 }), L("unclear"))).toEqual({ action: "decline_unclear" });
  });
  it("vague 'pay more' without a number is unclear", () => expect(decide(s(), L("fee_request", null))).toEqual({ action: "clarify" }));
  it("opt-out wins over everything", () => expect(decide(s(), L("opt_out", 12000))).toEqual({ action: "opt_out" }));
  it("out-of-brief → escalate", () =>
    expect(decide(s(), L("accept", null, { out_of_brief: true, out_of_brief_topic: "exclusivity" }))).toEqual({ action: "escalate", reason: "out_of_brief:exclusivity" }));
  it("invalid label → escalate", () => expect(decide(s(), null)).toEqual({ action: "escalate", reason: "labeler_invalid" }));
  it("final invitations are ignored", () => expect(decide(s({ status: "CONFIRMED" }), L("accept")).action).toBe("ignore"));
  it("G-a: never confirms above max for any fee", () => {
    for (const fee of [1, 9999, 14000, 14001, 50000, 99999999]) {
      for (const st of [s(), s({ status: "COUNTERED", offered_fee: 14000, counter_count: 1 })]) {
        const d = decide(st, L("fee_request", fee));
        expect(d.action).not.toBe("confirm"); // an ask alone never makes a deal
        if (d.action === "propose" || d.action === "counter") expect(d.fee).toBeLessThanOrEqual(14000);
      }
    }
  });
});

import { dayStartIso, istDate } from "@/lib/clock";
describe("IST day helpers", () => {
  it("istDate uses the IST calendar day", () => {
    expect(istDate(new Date("2026-11-29T09:54:00Z"))).toBe("2026-11-29");
    expect(istDate(new Date("2026-11-29T19:00:00Z"))).toBe("2026-11-30");
  });
  it("dayStartIso is IST midnight in UTC", () => expect(dayStartIso(new Date("2026-11-29T09:54:00Z"))).toBe("2026-11-28T18:30:00.000Z"));
});
