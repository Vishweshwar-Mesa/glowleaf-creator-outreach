import { Resend } from "resend";
import { getConfig } from "@/lib/config";
import { handle, json } from "@/lib/http";
import { getStore } from "@/lib/store";
import { handleInbound } from "@/lib/services/inbound";

export const maxDuration = 300;

/**
 * Resend "email.received" webhook → a real creator reply. The webhook carries metadata only, so the body
 * is fetched from the Receiving API. Signed with RESEND_WEBHOOK_SECRET (Svix headers); unsigned calls are refused.
 */
export const POST = handle(async (req: Request) => {
  const cfg = getConfig();
  if (!cfg.RESEND_WEBHOOK_SECRET || !cfg.RESEND_API_KEY) return json({ error: "inbound email is not configured" }, 503);
  const payload = await req.text();
  const resend = new Resend(cfg.RESEND_API_KEY.trim());
  let event: { type: string; data?: { email_id?: string } };
  try {
    event = resend.webhooks.verify({
      payload,
      headers: { id: req.headers.get("svix-id") ?? "", timestamp: req.headers.get("svix-timestamp") ?? "", signature: req.headers.get("svix-signature") ?? "" },
      webhookSecret: cfg.RESEND_WEBHOOK_SECRET.trim(),
    }) as typeof event;
  } catch {
    return json({ error: "invalid signature" }, 401);
  }
  if (event.type !== "email.received" || !event.data?.email_id) return json({ ignored: event.type });
  const { data, error } = await resend.emails.receiving.get(event.data.email_id);
  if (error || !data) return json({ error: `could not fetch received email: ${error?.message ?? "empty"}` }, 502); // Resend retries
  const out = await handleInbound(getStore(), data);
  // Unknown invite / bad input is final: answer 200 so Resend does not retry it forever (it is logged).
  return json(out, out.httpStatus >= 500 ? out.httpStatus : 200);
});
