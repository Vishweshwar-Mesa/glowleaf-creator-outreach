import type { Example } from "@/lib/labeler/examples";
import type { Label } from "@/lib/labeler/schema";
import type { Store } from "@/lib/store/types";
import type { FinalStatus } from "@/lib/types";

/** The intent a reply should have had, given the final status the manager says was right. */
const INTENT_FOR: Partial<Record<FinalStatus, Label["intent"]>> = {
  CONFIRMED: "accept",
  DECLINED: "decline",
  ESCALATED: "out_of_brief",
};

/**
 * Feedback loop (Store → Retrieve source): every manager correction, joined to the creator reply that drove
 * the decision, becomes an example (reply text + the intent the manager's status implies). Corrections to
 * NO_RESPONSE carry no reply intent and are skipped. Newest correction wins for the same invitation.
 */
export async function correctionExamples(store: Store, sinceIso?: string): Promise<Example[]> {
  const corrections = (await store.listCorrections(sinceIso)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const seen = new Set<string>();
  const out: Example[] = [];
  for (const c of corrections) {
    if (seen.has(c.invitation_id)) continue;
    seen.add(c.invitation_id);
    const intent = INTENT_FOR[c.correct_status];
    if (!intent) continue;
    const replies = (await store.listReplies({ invitation_id: c.invitation_id }))
      .filter((r) => r.label && !r.decision.startsWith("ignored") && r.decision !== "pending")
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const last = replies[0];
    if (!last?.body.trim()) continue;
    const had = (last.label as Partial<Label>).intent;
    if (had === intent) continue; // the label was right; the mistake was elsewhere
    out.push({ text: last.body, intent });
  }
  return out;
}
