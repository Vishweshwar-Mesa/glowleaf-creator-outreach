import { getConfig } from "@/lib/config";
import { getMessage, listInbox } from "@/lib/google/gmail";
import type { Store } from "@/lib/store/types";
import { accessToken, getConnection, patchConnection } from "./gmail-connection";
import { handleInbound } from "./inbound";

const SEEN_KEY = "gmail_seen_ids";
const KEEP = 500;

/**
 * Called by the minute timer (/api/tick) in live Gmail mode: read new inbox messages, skip our own
 * (X-Glowleaf-Outbound) and anything without [INV-xxx], and pass creator replies to the normal reply path.
 * Read-only access: the mailbox is never changed. Each message is handled once (seen list + reply dedupe).
 */
export async function pollGmail(store: Store, fetchFn?: typeof fetch) {
  const cfg = getConfig();
  if (cfg.EMAIL_MODE !== "live" || cfg.EMAIL_PROVIDER !== "gmail" || !(await getConnection(store))) return { polled: false, handled: 0 };
  const { token } = await accessToken(store, fetchFn);
  const ids = await listInbox(token, "in:inbox newer_than:3d", fetchFn);
  const seen = new Set((await store.getSetting<string[]>(SEEN_KEY)) ?? []);
  const fresh = ids.filter((id) => !seen.has(id)).reverse(); // oldest first
  const outcomes: { id: string; result: string }[] = [];
  for (const id of fresh) {
    const m = await getMessage(token, id, fetchFn);
    seen.add(id);
    if (m.ours || !/\[INV-[A-Z0-9-]+\]/i.test(m.subject)) continue;
    const r = await handleInbound(store, { id: `gmail:${m.id}`, from: m.from, subject: m.subject, text: m.text, html: m.html, message_id: m.messageId || `gmail:${m.id}` });
    outcomes.push({ id, result: r.ignored ?? `${r.invite_id}:${r.status}` });
  }
  await store.setSetting(SEEN_KEY, [...seen].slice(-KEEP));
  await patchConnection(store, { last_polled_at: new Date().toISOString() });
  return { polled: true, handled: outcomes.length, outcomes };
}
