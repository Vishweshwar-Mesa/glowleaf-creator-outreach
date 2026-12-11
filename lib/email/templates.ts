import type { FinalStatus, Invitation } from "@/lib/types";

export const fmtFee = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;
const first = (name: string) => name.split(/\s+/)[0] || name;
// Written like a person's note (spam filters score marketing-style templates and "unsubscribe" footers on
// first contact). Opting out is still one word: "stop" or "not interested" (precheck), plus List-Unsubscribe.
const sig = "\n\nThanks,\nGlowleaf Partnerships team\n\n(Not for you? Just reply \"stop\" and we won't email again.)";
/**
 * Every email to a creator uses the same subject, so the whole negotiation is one email thread for both sides
 * (a reply in a conversation the creator is already part of is far less likely to be filtered as spam).
 * It still starts with the invite ID, as the brief requires. The first line of each body says what happened.
 */
export const threadSubject = (i: Pick<Invitation, "invite_id" | "campaign">) => `[${i.invite_id}] ${i.campaign} collaboration`;

type Inv = Pick<Invitation, "invite_id" | "creator_name" | "campaign" | "deliverables" | "post_deadline" | "offered_fee">;
export interface Mail {
  subject: string;
  body: string;
}

const brief = (i: Inv) => `What we'd need: ${i.deliverables}, posted by ${i.post_deadline}.`;

export const T = {
  invite: (i: Inv): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nI'm writing from Glowleaf, a skincare brand in Mumbai. We've enjoyed your content and would like to work with you on ${i.campaign}.\n\n${brief(i)} We'd pay ${fmtFee(i.offered_fee)} for it.\n\nIf that works for you, just reply "yes". If you usually charge something different, reply with your fee and we'll get back to you.${sig}`,
  }),
  reminder: (i: Inv): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nJust checking you saw my note about ${i.campaign}. ${brief(i)} The fee is ${fmtFee(i.offered_fee)}.\n\nA quick "yes" is all we need. If we don't hear back, I'll close this one and won't follow up again.${sig}`,
  }),
  counter: (i: Inv, fee: number): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nOur best offer: ${fmtFee(fee)}. Thank you for coming back to us. That's the most we can offer for this campaign, and it is our final number.\n\n${brief(i)}\n\nReply "yes" to confirm at ${fmtFee(fee)}.${sig}`,
  }),
  propose: (i: Inv, fee: number): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nThanks for coming back to us. We can do ${fmtFee(fee)} for this campaign.\n\n${brief(i)}\n\nReply "yes" to confirm at ${fmtFee(fee)}. Nothing is booked until you confirm.${sig}`,
  }),
  clarify: (i: Inv): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nThanks for your reply. We weren't sure what you meant. Could you reply with a clear "yes" to confirm at ${fmtFee(i.offered_fee)}, tell us the fee you'd like, or let us know it's a no?\n\n${brief(i)}${sig}`,
  }),
  confirm: (i: Inv, fee: number): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nConfirmed! You're booked for ${i.campaign} at ${fmtFee(fee)}. Here are the details for your records:\n\nInvite ID: ${i.invite_id}\nCampaign: ${i.campaign}\nDeliverables: ${i.deliverables}\nPost by: ${i.post_deadline}\nAgreed fee: ${fmtFee(fee)}\n\nNext: our team will send you the product and the creative brief. If anything changes, just reply to this email.${sig}`,
  }),
  declineOverMax: (i: Inv): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nThank you for considering ${i.campaign}. Unfortunately we can't go above our final offer for this campaign, so we'll have to pass this time. We'd love to stay in touch for future collaborations.${sig}`,
  }),
  declineAck: (i: Inv): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nThanks for letting us know. We hope to work together on a future campaign.${sig}`,
  }),
  declineUnclear: (i: Inv): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nWe couldn't confirm the collaboration from your replies, so we're closing this invitation for now. Thank you for your time.${sig}`,
  }),
  holding: (i: Inv): Mail => ({
    subject: threadSubject(i),
    body: `Hi ${first(i.creator_name)},\n\nThanks for your message. I've passed your request to our partnerships manager, who will get back to you directly.${sig}`,
  }),
};

export const M = {
  escalation: (i: Invitation, reason: string, excerpt: string): Mail => ({
    subject: `ESCALATION [${i.invite_id}]`, // exact format from the brief; details are in the body
    body: `${i.invite_id} needs your decision. Nothing has been agreed or refused.\n\nCreator: ${i.creator_name} <${i.creator_email}> (${i.creator_id})\nCampaign: ${i.campaign}\nReason: ${reasonText(reason)}\nCurrent offer on the table: ${fmtFee(i.offered_fee)} (approved max ${fmtFee(i.max_fee)})\n\nCreator's message:\n${quote(excerpt)}\n\nThe creator has been told you will reply directly. Please reply to them from your own inbox.`,
  }),
  /** Exactly the brief's format: one line per invitation, nothing else. */
  summary: (lines: string[]): Mail => ({
    subject: "Creator outreach summary",
    body: lines.join("\n"),
  }),
  /** Live copy only, sent right after the summary: who, which campaign, the price and the negotiation. */
  summaryDetails: (details: string): Mail => ({
    subject: "Creator outreach: negotiation details",
    body: details,
  }),
  validation: (errors: string[]): Mail => ({
    subject: "Creator outreach: upload rejected (incomplete file)",
    body: `Your upload was NOT processed and no creator has been emailed, because the file is incomplete:\n\n${errors.map((e) => `- ${e}`).join("\n")}\n\nPlease fix these and upload again.`,
  }),
  costAlert: (spent: number, limit: number): Mail => ({
    subject: "Creator outreach: AI spend alert",
    body: `AI spend today is Rs ${spent.toFixed(2)}, at or above the alert threshold of Rs ${limit}. Automation continues; check the cost dashboard.`,
  }),
  costKill: (spent: number, limit: number): Mail => ({
    subject: "Creator outreach: AI calls stopped (cost kill switch)",
    body: `AI spend today is Rs ${spent.toFixed(2)}, at or above the kill threshold of Rs ${limit}. AI calls are stopped for today. New creator replies will be escalated to you instead of being handled automatically.`,
  }),
  halt: (rate: number): Mail => ({
    subject: "Creator outreach: automation halted (correction rate)",
    body: `Manager corrections reached ${(rate * 100).toFixed(0)}% of decisions (limit 20%). Automation is halted: new replies are escalated to you and new uploads are refused until the setting is cleared after a root-cause review.`,
  }),
  capacity: (count: number): Mail => ({
    subject: "Creator outreach: daily capacity warning",
    body: `Today's uploads now cover ${count} invitations. The email provider allows 100 emails a day (about 4-5 per creator), so above 20 invitations a day some follow-ups may be delayed. Uploads above 25 a day are refused.`,
  }),
};

export function summaryLine(inviteId: string, status: FinalStatus, fee: number | null) {
  return `${inviteId} | ${status} | ${status === "CONFIRMED" && fee !== null ? fee : "-"}`;
}

function reasonText(r: string) {
  if (r.includes("exclusivity")) return "Exclusivity request";
  if (r.includes("ad_reuse")) return "Ad reuse / usage rights request";
  if (r.includes("out_of_brief")) return "Request outside the brief";
  if (r === "labeler_invalid" || r === "labeler_failed") return "Reply could not be read automatically";
  if (r === "ai_killed") return "AI paused (cost kill switch)";
  if (r === "automation_halted") return "Automation halted";
  if (r === "fee_cap_violation") return "Fee cap check failed";
  if (r === "send_failed") return "Email delivery failed";
  return r;
}
const quote = (s: string) => s.split("\n").map((l) => `> ${l}`).join("\n");
