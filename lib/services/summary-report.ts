import { fmtFee } from "@/lib/email/templates";
import type { Store } from "@/lib/store/types";
import type { Invitation } from "@/lib/types";

/** Times in the manager's timezone (IST), e.g. "18:05". */
const hhmm = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(11, 16);
const firstFee = (body: string) => {
  const m = body.match(/Rs\s?([\d,]+)/);
  return m ? Number(m[1].replace(/,/g, "")) : null;
};
const excerpt = (t: string) => {
  const one = t.replace(/\s+/g, " ").trim();
  return one.length > 90 ? `${one.slice(0, 87)}…` : one;
};

const STEP: Record<string, (fee: number | null, inv: Invitation) => string> = {
  invite: (_f, i) => `Invited at ${fmtFee(i.standard_fee)}`,
  reminder: () => "Reminder sent (no reply yet)",
  propose: (f) => `We offered ${f ? fmtFee(f) : "their ask"} and asked them to confirm`,
  counter: (f) => `We came back once with the approved max, ${f ? fmtFee(f) : ""}`.trim(),
  clarify: () => "Asked them once to clarify",
  confirm: (f) => `Confirmed at ${f ? fmtFee(f) : ""}`.trim(),
  decline: () => "Closed politely",
  holding: () => "Holding note sent to the creator; escalated to you",
};

function result(i: Invitation) {
  if (i.status === "CONFIRMED") return `CONFIRMED at ${fmtFee(i.agreed_fee ?? 0)}`;
  if (i.status === "ESCALATED") return `ESCALATED: needs your decision (${(i.escalation_reason ?? "").replace(/^out_of_brief:/, "").replace(/_/g, " ")})`;
  if (i.status === "DECLINED") return i.opted_out ? "DECLINED: asked not to be emailed again" : "DECLINED";
  return i.status === "NO_RESPONSE" ? "NO RESPONSE after one reminder" : i.status;
}

/**
 * The manager's detailed report under the summary lines: per campaign, per invitation, who the creator is,
 * the result and price against the approved range, and the negotiation step by step with times.
 */
export async function summaryDetails(store: Store, invs: Invitation[]): Promise<string> {
  const out: string[] = ["DETAILS"];
  const byCampaign = new Map<string, Invitation[]>();
  for (const i of invs) byCampaign.set(i.campaign, [...(byCampaign.get(i.campaign) ?? []), i]);
  for (const [campaign, list] of byCampaign) {
    out.push("", `Campaign: ${campaign} (post by ${list[0].post_deadline})`, `Deliverables: ${list[0].deliverables}`);
    for (const i of list) {
      const [emails, replies] = await Promise.all([store.listEmails({ invitation_id: i.id }), store.listReplies({ invitation_id: i.id })]);
      const steps = [
        ...emails.filter((e) => STEP[e.kind]).map((e) => ({ at: e.created_at, text: STEP[e.kind](firstFee(e.body), i) })),
        ...replies.filter((r) => r.body.trim()).map((r) => ({ at: r.created_at, text: `Creator: "${excerpt(r.body)}"` })),
      ].sort((a, b) => a.at.localeCompare(b.at));
      out.push(
        "",
        `${i.invite_id} · ${i.creator_name} <${i.creator_email}>`,
        `  Result: ${result(i)}`,
        `  Standard fee ${fmtFee(i.standard_fee)}, approved max ${fmtFee(i.max_fee)}`,
        "  Negotiation:",
        ...steps.map((s) => `   ${hhmm(s.at)}  ${s.text}`),
      );
    }
  }
  const confirmed = invs.filter((i) => i.status === "CONFIRMED");
  const committed = confirmed.reduce((a, i) => a + (i.agreed_fee ?? 0), 0);
  const under = confirmed.reduce((a, i) => a + (i.max_fee - (i.agreed_fee ?? 0)), 0);
  const n = (s: string) => invs.filter((i) => i.status === s).length;
  out.push(
    "",
    `TOTALS: ${confirmed.length} confirmed, ${fmtFee(committed)} committed (${fmtFee(under)} under the approved max); ${n("DECLINED")} declined; ${n("NO_RESPONSE")} no response; ${n("ESCALATED")} need your decision.`,
  );
  return out.join("\n");
}
