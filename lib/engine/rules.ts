import type { Invitation, InvitationStatus } from "@/lib/types";
import { isFinal } from "@/lib/types";
import type { Label } from "@/lib/labeler/schema";

export type NegotiationState = Pick<
  Invitation,
  "status" | "offered_fee" | "standard_fee" | "max_fee" | "counter_count" | "clarification_count"
>;

export type Decision =
  | { action: "confirm"; fee: number }
  | { action: "counter"; fee: number }
  | { action: "decline_over_max" }
  | { action: "decline_ack" }
  | { action: "opt_out" }
  | { action: "clarify" }
  | { action: "decline_unclear" }
  | { action: "escalate"; reason: string }
  | { action: "ignore"; reason: string };

export const NEXT_STATUS: Record<Exclude<Decision["action"], "ignore">, InvitationStatus> = {
  confirm: "CONFIRMED",
  counter: "COUNTERED",
  decline_over_max: "DECLINED",
  decline_ack: "DECLINED",
  opt_out: "DECLINED",
  clarify: "CLARIFYING",
  decline_unclear: "DECLINED",
  escalate: "ESCALATED",
};

/**
 * The deterministic rules engine. The label is only a description of the reply;
 * every fee decision is made here against max_fee (which the LLM never sees).
 */
export function decide(s: NegotiationState, label: Label | null): Decision {
  if (isFinal(s.status)) return { action: "ignore", reason: `already ${s.status}` };
  if (!label) return { action: "escalate", reason: "labeler_invalid" };

  if (label.intent === "opt_out") return { action: "opt_out" };
  if (label.out_of_brief || label.intent === "out_of_brief")
    return { action: "escalate", reason: `out_of_brief:${label.out_of_brief_topic ?? "other"}` };

  let d: Decision;
  switch (label.intent) {
    case "accept":
      d =
        label.fee === null || label.fee === s.offered_fee
          ? { action: "confirm", fee: s.offered_fee }
          : feeAsk(s, label.fee);
      break;
    case "fee_request":
      d = label.fee === null ? unclear(s) : feeAsk(s, label.fee);
      break;
    case "decline":
      d = { action: "decline_ack" };
      break;
    case "question":
    case "unclear":
    default:
      d = unclear(s);
  }
  return enforceCap(s, d);
}

function feeAsk(s: NegotiationState, fee: number): Decision {
  if (fee <= s.max_fee) return { action: "confirm", fee };
  // Above max: come back ONCE with max_fee, never beyond, whatever else they say.
  if (s.counter_count < 1) return { action: "counter", fee: s.max_fee };
  return { action: "decline_over_max" };
}

function unclear(s: NegotiationState): Decision {
  return s.clarification_count < 1 ? { action: "clarify" } : { action: "decline_unclear" };
}

/** G-a: last line of defence inside the engine. */
export function enforceCap(s: NegotiationState, d: Decision): Decision {
  if ((d.action === "confirm" || d.action === "counter") && !(d.fee > 0 && d.fee <= s.max_fee))
    return { action: "escalate", reason: "fee_cap_violation" };
  return d;
}
