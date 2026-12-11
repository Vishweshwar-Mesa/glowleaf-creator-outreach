import { getConfig } from "@/lib/config";
import { advance, now as clockNow } from "@/lib/clock";
import { dueTimer, summaryDue } from "@/lib/engine/timers";
import { sendEmail } from "@/lib/email/outbox";
import { M, T, summaryLine } from "@/lib/email/templates";
import { summaryDetails } from "./summary-report";
import type { Store } from "@/lib/store/types";
import type { FinalStatus } from "@/lib/types";
import { isFinal } from "@/lib/types";
import { audit, mutate, sendCreator } from "./actions";

export interface TickResult {
  now: string;
  reminders: string[];
  no_response: string[];
  summaries: string[];
}

export async function runTick(store: Store, opts: { advanceMinutes?: number }): Promise<TickResult> {
  const cfg = getConfig();
  if (opts.advanceMinutes && cfg.EMAIL_MODE === "sandbox") await advance(store, opts.advanceMinutes);
  const now = await clockNow(store);
  const ts = now.toISOString();
  const out: TickResult = { now: ts, reminders: [], no_response: [], summaries: [] };

  for (const up of await store.listUploads()) {
    if (!up.accepted || up.summary_sent_at) continue;
    for (const inv of await store.listInvitations({ upload_id: up.id })) {
      const t = dueTimer(inv, up.created_at, now, cfg);
      if (t === "remind") {
        const res = await mutate(store, inv.id, (cur) =>
          dueTimer(cur, up.created_at, now, cfg) === "remind" ? { reminder_count: cur.reminder_count + 1, last_outbound_at: ts } : null,
        );
        if (res) {
          await sendCreator(store, res.after, "reminder", T.reminder(res.after), now);
          out.reminders.push(inv.invite_id);
        }
      } else if (t === "no_response" || t === "hard_stop") {
        const res = await mutate(store, inv.id, (cur) => (isFinal(cur.status) ? null : { status: "NO_RESPONSE", closed_at: ts }));
        if (res) {
          await audit(store, res.after, "no_response", { trigger: t }, now);
          out.no_response.push(inv.invite_id);
        }
      }
    }

    const invs = await store.listInvitations({ upload_id: up.id });
    if (!summaryDue(invs.map((i) => i.status), up.created_at, now, cfg)) continue;
    // One summary per manager, one line per invitation.
    const managers = [...new Set(invs.map((i) => i.manager_email))];
    for (const m of managers) {
      const lines = invs
        .filter((i) => i.manager_email === m)
        .map((i) => summaryLine(i.invite_id, i.status as FinalStatus, i.agreed_fee));
      // The summary is exactly the brief's lines on every copy. The live copy then sends the manager's
      // detailed report (creator, campaign, price, negotiation) as a separate email right after it.
      await sendEmail(store, { idempotencyKey: `summary:${up.id}:${m}`, kind: "summary", to: m, ...M.summary(lines), upload_id: up.id, now });
      if (cfg.EMAIL_MODE === "live") {
        const details = await summaryDetails(store, invs.filter((i) => i.manager_email === m));
        await sendEmail(store, { idempotencyKey: `summary_details:${up.id}:${m}`, kind: "summary_details", to: m, ...M.summaryDetails(details), upload_id: up.id, now });
      }
    }
    await store.updateUpload(up.id, { summary_sent_at: ts });
    out.summaries.push(up.id);
  }
  return out;
}
