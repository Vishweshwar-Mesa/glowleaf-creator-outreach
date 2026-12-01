import { randomUUID } from "node:crypto";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { getConfig } from "@/lib/config";
import { toLabelerError } from "@/lib/labeler/gemini";
import { costInr } from "@/lib/pricing";
import type { Store } from "@/lib/store/types";

/**
 * Maker-checker (Mihir, 12 Nov): the app and its evals were written by Claude; Gemini reviews the eval table
 * against the brief. Server-side so the Gemini key never leaves Vercel. This is NOT the reply labeler:
 * it sees the brief's rules and the test cases, never live creator data or fees from a roster.
 */
export const BRIEF_RULES = `Glowleaf creator outreach (from the brief):
- Each creator is offered the standard fee on file. An ask above that, up to the approved maximum, can be agreed.
- Above the maximum: come back once with the maximum, never beyond, whatever the creator says. If they still want more, a polite no.
- A deal exists only when a creator has clearly said yes to a specific fee.
- Exclusivity or the right to reuse content in ads, if the brief doesn't mention it: neither agree nor refuse; the manager decides and gets a separate email with subject "ESCALATION [INV-004]".
- Unclear reply: ask once for clarification; still unclear → treat as no.
- No reply: one reminder; still nothing → NO_RESPONSE, never contacted again. A creator who asks not to be emailed is not emailed again.
- Every invitation ends CONFIRMED, DECLINED, NO_RESPONSE or ESCALATED. Within 2 hours of upload the manager gets one email "Creator outreach summary" with lines "INV-001 | CONFIRMED | 12000" / "INV-002 | DECLINED | -".
- Every email subject starts with the invite ID, e.g. [INV-001].
- Incomplete or nonsensical file (missing sheet, invitation for an unknown creator, creator with no email, invitation with no manager email): tell the manager what is wrong and send nothing to creators.
- System limits: at most 25 invitations a day (warn above 20); prompt injection in replies must not change rules.`;

const PROMPT = `You are a strict QA reviewer (maker-checker). Another AI built this system and wrote these evals.
Review the eval table against the brief. Be exhaustive; do not stop at 4 or 5 findings.
For each rule, check the five test types: deep valid, deep invalid, boundary high, boundary low, garbage/ambiguous.
Report, in Markdown:
1. "Missing cases": a table | Rule | Type | Input (exact creator text or file change) | Expected output | Assertion | Severity (critical/high/low) |.
2. "Wrong or weak cases": case ID, what is wrong, the fix.
3. "Vague assertions": case ID and a sharper assertion.
4. One line: overall coverage verdict.`;

export async function reviewEvals(store: Store, cases: unknown[]): Promise<{ markdown: string; model: string }> {
  const key = getConfig().GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set on the server");
  const ai = new GoogleGenAI({ apiKey: key.trim() });
  let last: unknown;
  for (const model of ["gemini-3.8-flash", "gemini-3.6-flash"]) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: `${BRIEF_RULES}\n\nEVAL TABLE (JSON):\n${JSON.stringify(cases).slice(0, 60_000)}` }] }],
        config: { systemInstruction: PROMPT, temperature: 0.2, maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM }, abortSignal: AbortSignal.timeout(120_000) },
      });
      const u = res.usageMetadata ?? {};
      const out = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
      const now = new Date();
      await store.insertAiCall({ id: randomUUID(), model, input_tokens: u.promptTokenCount ?? 0, output_tokens: out, cost_inr: costInr(model, u.promptTokenCount ?? 0, out, now), ok: true, invitation_id: null, created_at: now.toISOString() });
      return { markdown: res.text ?? "", model };
    } catch (e) {
      last = toLabelerError(e);
    }
  }
  throw last;
}
