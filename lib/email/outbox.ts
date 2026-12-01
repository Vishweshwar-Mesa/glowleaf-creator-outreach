import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { buildRaw, displayName, sendGmail } from "@/lib/google/gmail";
import { getStore } from "@/lib/store";
import { accessToken, getConnection } from "@/lib/services/gmail-connection";
import { getConfig, LIMITS } from "@/lib/config";
import { dayStartIso } from "@/lib/clock";
import { withRetry } from "@/lib/retry";
import { MANAGER_KINDS, type Store } from "@/lib/store/types";
import type { Email, EmailKind, Invitation } from "@/lib/types";
import { isFinal } from "@/lib/types";

/** Kinds that may still go out once an invitation is final (they ARE the closing message). */
const CLOSING_KINDS = new Set<EmailKind>(["confirm", "decline", "holding"]);
const FEE_RE = /(?:₹|\bRs\.?|\bINR)\s?(\d[\d,]*)/gi;

export interface OutboundRequest {
  idempotencyKey: string;
  kind: EmailKind;
  to: string;
  subject: string;
  body: string;
  upload_id: string | null;
  invitation?: Invitation; // required for creator emails
  now: Date;
}

export type OutboundResult =
  | { ok: true; email: Email; duplicate: boolean }
  | { ok: false; blocked: string; email?: Email };

export class FeeCapError extends Error {}

/** G-a: every rupee amount in a creator email must be ≤ max_fee. */
export function assertFeeCap(body: string, maxFee: number) {
  for (const m of body.matchAll(FEE_RE)) {
    const n = Number(m[1].replace(/,/g, ""));
    if (n > maxFee) throw new FeeCapError(`fee ${n} above max_fee ${maxFee}`);
  }
}

type Sender = (e: Email) => Promise<string>; // returns provider id
export const isReservedAddress = (addr: string) => /@(?:[^@]*\.)?example\.(?:com|org|net)$|\.(?:test|invalid|example)$/i.test(addr.trim());

let senderOverride: Sender | undefined;
/** Tests only. */
export const setSender = (s: Sender | undefined) => (senderOverride = s);

/** Gmail (manager's account via OAuth): follow-ups go into the same Gmail thread as the invite. */
let lastGmailSend = 0;
const GMAIL_SPACING_MS = 2500;

async function gmailSender(e: Email): Promise<string> {
  const store = getStore();
  const { token, email } = await accessToken(store);
  // A person doesn't send identical emails to five people in the same second: space sends out.
  const wait = lastGmailSend + GMAIL_SPACING_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastGmailSend = Date.now();
  // The sender's real name with the brand in brackets: a brand-only name on a personal address reads as impersonation.
  const who = (await getConnection(store))?.name?.trim();
  const from = `${displayName(who ? `${who} (Glowleaf)` : "Glowleaf Partnerships")} <${email}>`;
  const creator = !MANAGER_KINDS.has(e.kind);
  const prior = e.invitation_id ? (await store.listEmails({ invitation_id: e.invitation_id })).map((x) => x.provider_id).find((p) => p?.startsWith("gmail:")) : undefined;
  const threadId = prior?.split(":")[2];
  // Answer inside the conversation: link to the creator's latest reply (its Message-ID), so it threads for them too.
  const lastReply = e.invitation_id
    ? (await store.listReplies({ invitation_id: e.invitation_id })).map((r) => r.dedupe_key).filter((k) => k.startsWith("msg:<")).at(-1)?.slice(4)
    : undefined;
  const raw = buildRaw({ from, to: e.to, subject: e.subject, body: e.body, tag: e.idempotency_key.slice(0, 120), unsubscribe: creator ? email : undefined, inReplyTo: lastReply });
  const r = await sendGmail(token, raw, threadId);
  return `gmail:${r.id}:${r.threadId}`;
}

async function resendSender(e: Email): Promise<string> {
  const cfg = getConfig();
  if (!cfg.RESEND_API_KEY || !cfg.RESEND_FROM) throw new Error("RESEND_API_KEY / RESEND_FROM not set");
  const { data, error } = await new Resend(cfg.RESEND_API_KEY.trim()).emails.send(
    { from: cfg.RESEND_FROM, to: e.to, subject: e.subject, text: e.body, ...(cfg.RESEND_REPLY_TO ? { replyTo: cfg.RESEND_REPLY_TO } : {}) },
    { idempotencyKey: e.idempotency_key.slice(0, 256) },
  );
  if (error) throw new Error(`resend: ${error.message}`);
  return data?.id ?? "unknown";
}

/**
 * The single gate for every outbound email. Order of checks:
 * subject prefix → opt-out/suppression (G-d) → open-status → fee cap (G-a) → idempotency (G-f) → daily ceiling (G-j) → send with retry (G-h).
 */
export async function sendEmail(store: Store, req: OutboundRequest): Promise<OutboundResult> {
  const cfg = getConfig();
  const isManager = MANAGER_KINDS.has(req.kind);
  const inv = req.invitation;
  const to = req.to.trim().toLowerCase();

  const block = async (reason: string): Promise<OutboundResult> => {
    await store.insertEvent({
      id: randomUUID(),
      invitation_id: inv?.id ?? null,
      upload_id: req.upload_id,
      type: "email_blocked",
      detail: { reason, kind: req.kind, to, subject: req.subject },
      created_at: req.now.toISOString(),
    });
    return { ok: false, blocked: reason };
  };

  if (!isManager) {
    if (!inv) return block("creator email without invitation");
    if (!req.subject.startsWith(`[${inv.invite_id}]`)) return block("subject prefix missing");
    if (inv.opted_out || (await store.isSuppressed(to))) return block("opted_out");
    if (isFinal(inv.status) && !CLOSING_KINDS.has(req.kind)) return block(`invitation already ${inv.status}`);
    try {
      assertFeeCap(req.body, inv.max_fee);
    } catch (e) {
      return block(`fee_cap: ${(e as Error).message}`);
    }
  }

  const existing = (await store.listEmails({ to })).find((e) => e.idempotency_key === req.idempotencyKey);
  if (existing) return { ok: true, email: existing, duplicate: true };

  const sentToday = await store.countEmailsSince(dayStartIso(req.now));
  const cap = isManager ? LIMITS.DAILY_EMAIL_CEILING : LIMITS.DAILY_EMAIL_CEILING - LIMITS.MANAGER_EMAIL_RESERVE;
  if (sentToday.total >= cap) return block(`daily email ceiling (${sentToday.total}/${LIMITS.DAILY_EMAIL_CEILING})`);

  const email: Email = {
    id: randomUUID(),
    idempotency_key: req.idempotencyKey,
    upload_id: req.upload_id,
    invitation_id: inv?.id ?? null,
    invite_id: inv?.invite_id ?? null,
    kind: req.kind,
    to,
    subject: req.subject,
    body: req.body,
    mode: cfg.EMAIL_MODE,
    status: "stored",
    provider_id: null,
    error: null,
    created_at: req.now.toISOString(),
  };
  const ins = await store.insertEmail(email);
  if (ins.duplicate) return { ok: true, email: ins.email, duplicate: true };

  // Reserved test domains (RFC 2606: example.com/.org/.net, .test, .invalid) are never handed to the provider,
  // even in live mode: demo and eval data stay in the app instead of bouncing and hurting the sender's reputation.
  if (!senderOverride && isReservedAddress(to)) return { ok: true, email, duplicate: false };

  if (cfg.EMAIL_MODE === "live" || senderOverride) {
    const send = senderOverride ?? (cfg.EMAIL_PROVIDER === "gmail" ? gmailSender : resendSender);
    const r = await withRetry(() => send(email));
    if (!r.ok) {
      await store.updateEmail(email.id, { status: "failed", error: r.error ?? "send failed" });
      return { ok: false, blocked: `send_failed: ${r.error}`, email: { ...email, status: "failed" } };
    }
    await store.updateEmail(email.id, { status: "sent", provider_id: r.value ?? null });
    return { ok: true, email: { ...email, status: "sent", provider_id: r.value ?? null }, duplicate: false };
  }
  return { ok: true, email, duplicate: false };
}
