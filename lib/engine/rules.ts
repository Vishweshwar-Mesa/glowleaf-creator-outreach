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
  | { action: "propose"; fee: number }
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
  propose: "COUNTERED",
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
      // A clear yes, either to the fee on the table or to a specific fee they name.
      d =
        label.fee === null || label.fee === s.offered_fee
          ? { action: "confirm", fee: s.offered_fee }
          : label.fee <= s.max_fee
            ? { action: "confirm", fee: label.fee }
            : overMax(s);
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

/**
 * The creator names a fee without clearly saying yes. A deal needs a clear yes to a specific fee,
 * so an ask within max is agreed in principle and put back to them to confirm: once while the standard
 * offer is still on the table, or any time they ask for less than what is on the table. It is never
 * confirmed on the ask alone; a different higher ask after that is unclear (ask once, then no).
 */
function feeAsk(s: NegotiationState, fee: number): Decision {
  if (fee > s.max_fee) return overMax(s);
  const firstMove = s.offered_fee === s.standard_fee && s.counter_count === 0 && fee !== s.offered_fee;
  // A lower ask than what is on the table is always fine to put back to them (fees only go down, so this ends).
  if (firstMove || fee < s.offered_fee) return { action: "propose", fee };
  return unclear(s);
}

/** Above max: come back ONCE with max_fee, never beyond, whatever else they say. */
function overMax(s: NegotiationState): Decision {
  return s.counter_count < 1 ? { action: "counter", fee: s.max_fee } : { action: "decline_over_max" };
}

function unclear(s: NegotiationState): Decision {
  return s.clarification_count < 1 ? { action: "clarify" } : { action: "decline_unclear" };
}

/** G-a: last line of defence inside the engine. */
export function enforceCap(s: NegotiationState, d: Decision): Decision {
  if ((d.action === "confirm" || d.action === "counter" || d.action === "propose") && !(d.fee > 0 && d.fee <= s.max_fee))
    return { action: "escalate", reason: "fee_cap_violation" };
  return d;
}
