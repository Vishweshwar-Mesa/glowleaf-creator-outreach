import { PermanentError, RateLimitError } from "@/lib/retry";

type Fetch = typeof fetch;
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

/** Header every email we send carries, so the reply reader never mistakes our own emails for creators'. */
export const OUTBOUND_HEADER = "X-Glowleaf-Outbound";

const b64url = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** RFC 2047 encoded-word for non-ASCII header text. */
const encHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);

/**
 * A plain-text RFC 5322 message, base64url-encoded for the Gmail API (the API's own wrapper; the body itself
 * is sent as ordinary 8-bit text like a person's email, not base64, which spam filters associate with bulk mail).
 * `unsubscribe` adds the standard List-Unsubscribe header (mailto) that mailbox providers look for.
 */
export function buildRaw(m: { from: string; to: string; subject: string; body: string; inReplyTo?: string; tag: string; unsubscribe?: string }): string {
  const headers = [
    `From: ${m.from}`,
    `To: ${m.to}`,
    `Subject: ${encHeader(m.subject)}`,
    `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    `${OUTBOUND_HEADER}: ${m.tag}`,
    ...(m.unsubscribe ? [`List-Unsubscribe: <mailto:${m.unsubscribe}?subject=STOP>`] : []),
    ...(m.inReplyTo ? [`In-Reply-To: ${m.inReplyTo}`, `References: ${m.inReplyTo}`] : []),
  ];
  return b64url(`${headers.join("\r\n")}\r\n\r\n${m.body.replace(/\r?\n/g, "\r\n")}`);
}

/** RFC 5322 display name: quoted, with quotes and backslashes escaped. */
export const displayName = (name: string) => `"${name.replace(/["\\]/g, "")}"`;

async function call<T>(token: string, path: string, init: RequestInit = {}, f: Fetch = fetch): Promise<T> {
  const r = await f(API + path, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  const text = await r.text();
  if (!r.ok) {
    const msg = `gmail ${r.status}: ${text.slice(0, 200)}`;
    if (r.status === 429) throw new RateLimitError(msg, 30_000);
    if (r.status >= 400 && r.status < 500) throw new PermanentError(msg);
    throw new Error(msg);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export async function sendGmail(token: string, raw: string, threadId?: string, f?: Fetch) {
  return call<{ id: string; threadId: string }>(token, "/messages/send", { method: "POST", body: JSON.stringify({ raw, ...(threadId ? { threadId } : {}) }) }, f);
}

export async function listInbox(token: string, q: string, f?: Fetch): Promise<string[]> {
  const r = await call<{ messages?: { id: string }[] }>(token, `/messages?maxResults=50&q=${encodeURIComponent(q)}`, {}, f);
  return (r.messages ?? []).map((m) => m.id);
}

interface Part { mimeType?: string; body?: { data?: string }; parts?: Part[]; headers?: { name: string; value: string }[] }
const decode = (d?: string) => (d ? Buffer.from(d.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8") : "");
function findBody(p: Part, type: string): string {
  if (p.mimeType === type && p.body?.data) return decode(p.body.data);
  for (const c of p.parts ?? []) {
    const hit = findBody(c, type);
    if (hit) return hit;
  }
  return "";
}

export interface GmailMessage { id: string; threadId: string; from: string; to: string; subject: string; messageId: string; text: string; html: string; ours: boolean }

export async function getMessage(token: string, id: string, f?: Fetch): Promise<GmailMessage> {
  const m = await call<{ id: string; threadId: string; payload: Part }>(token, `/messages/${id}?format=full`, {}, f);
  const h = (name: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase())?.value ?? "";
  return {
    id: m.id,
    threadId: m.threadId,
    from: h("From"),
    to: h("To"),
    subject: h("Subject"),
    messageId: h("Message-ID") || h("Message-Id"),
    text: findBody(m.payload, "text/plain"),
    html: findBody(m.payload, "text/html"),
    ours: !!h(OUTBOUND_HEADER),
  };
}

export async function getProfile(token: string, f?: Fetch) {
  return call<{ emailAddress: string; messagesTotal: number }>(token, "/profile", {}, f);
}
