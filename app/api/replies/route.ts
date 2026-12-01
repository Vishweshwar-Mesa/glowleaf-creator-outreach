import { z } from "zod";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { handleReply } from "@/lib/services/replies";

export const maxDuration = 300;

const Body = z.object({
  invite_id: z.string().max(64).optional(),
  subject: z.string().max(500).optional(),
  from: z.string().max(320).optional(),
  body: z.string().max(20000),
  message_id: z.string().max(500).optional(),
});

/** Accept the common names a script might use for each field. */
function normalizeReply(r: Record<string, unknown>) {
  const pick = (...keys: string[]) => keys.map((k) => r[k]).find((v) => typeof v === "string" && v !== "") as string | undefined;
  return {
    invite_id: pick("invite_id", "inviteId", "invite", "invitation_id", "invitationId", "id"),
    subject: pick("subject"),
    from: pick("from", "sender", "from_email", "email", "creator_email"),
    body: pick("body", "text", "message", "reply", "content", "email_body", "reply_text") ?? (typeof r.body === "string" ? r.body : undefined),
    message_id: pick("message_id", "messageId"),
  };
}

/** A creator reply. Also usable as an inbound-email webhook target ({from, subject, text|body}). */
export const POST = handle(async (req: Request) => {
  const raw = await req.json().catch(() => null);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return json({ error: "send a JSON object, e.g. {\"invite_id\":\"INV-001\",\"body\":\"Yes, happy to\"}" }, 400);
  const parsed = Body.safeParse(normalizeReply(raw as Record<string, unknown>));
  if (!parsed.success) return json({ error: "invalid body", issues: parsed.error.issues }, 400);
  const out = await handleReply(getStore(), parsed.data);
  return json(out, out.httpStatus);
});
