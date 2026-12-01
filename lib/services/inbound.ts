import { randomUUID } from "node:crypto";
import type { Store } from "@/lib/store/types";
import { handleReply, resolveInviteId, type ReplyOutcome } from "./replies";

/** The parts of a received email we use (Resend Receiving API: GET /emails/receiving/{id}). */
export interface ReceivedEmail {
  id: string;
  from: string;
  subject: string;
  text: string | null;
  html: string | null;
  message_id: string;
}

/** "Riya Kapoor <riya@example.com>" → "riya@example.com" */
export const bareAddress = (from: string) => (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();

const htmlToText = (html: string) =>
  html
    .replace(/<(br|\/p|\/div)\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

/**
 * A real creator reply arrives by email. Only the invitation's own creator address is accepted
 * (a manager answering an ESCALATION email, or anyone else, is logged and ignored), then the reply
 * goes through exactly the same path as the API: pre-checks → labeler → rules engine → outbox.
 */
export async function handleInbound(store: Store, email: ReceivedEmail): Promise<ReplyOutcome & { ignored?: string }> {
  const from = bareAddress(email.from);
  const inviteId = resolveInviteId({ subject: email.subject, body: "" });
  const log = async (reason: string) => {
    await store.insertEvent({
      id: randomUUID(),
      invitation_id: null,
      upload_id: null,
      type: "inbound_ignored",
      detail: { reason, from, subject: email.subject.slice(0, 200), email_id: email.id },
      created_at: new Date().toISOString(),
    });
    return { httpStatus: 200, ignored: reason };
  };
  if (!inviteId) return log("no [INV-xxx] in subject");
  const candidates = await store.findInvitationsByInviteId(inviteId);
  if (!candidates.length) return log(`unknown invitation ${inviteId}`);
  if (!candidates.some((c) => c.creator_email === from)) return log("sender is not this invitation's creator");
  const body = email.text?.trim() || (email.html ? htmlToText(email.html) : "");
  return handleReply(store, { invite_id: inviteId, subject: email.subject, from, body, message_id: email.message_id || email.id });
}
