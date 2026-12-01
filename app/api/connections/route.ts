import { connection } from "next/server";
import { z } from "zod";
import { sessionEmail } from "@/lib/auth/session";
import { decryptSecret } from "@/lib/auth/crypto";
import { getConfig } from "@/lib/config";
import { now as clockNow } from "@/lib/clock";
import { sendEmail } from "@/lib/email/outbox";
import { revoke } from "@/lib/google/oauth";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { disconnect, getConnection } from "@/lib/services/gmail-connection";

/** Settings → Connections: what this copy is wired to (never returns tokens). */
export const GET = handle(async (req: Request) => {
  await connection();
  const cfg = getConfig();
  const c = await getConnection(getStore());
  return json({
    email_mode: cfg.EMAIL_MODE,
    email_provider: cfg.EMAIL_PROVIDER,
    require_login: cfg.REQUIRE_LOGIN,
    google_configured: !!(cfg.GOOGLE_CLIENT_ID && cfg.GOOGLE_CLIENT_SECRET && cfg.AUTH_SECRET),
    signed_in: await sessionEmail(req),
    gmail: c ? { connected: true, email: c.email, name: c.name, connected_at: c.connected_at, scopes: c.scopes, last_error: c.last_error, last_polled_at: c.last_polled_at } : { connected: false },
  });
});

const Body = z.object({ action: z.enum(["disconnect", "test"]) });

export const POST = handle(async (req: Request) => {
  const cfg = getConfig();
  const who = await sessionEmail(req);
  if (cfg.REQUIRE_LOGIN && !who) return json({ error: "sign in required" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: 'action must be "disconnect" or "test"' }, 400);
  const store = getStore();
  const c = await getConnection(store);
  if (!c) return json({ error: "Gmail is not connected" }, 409);
  if (parsed.data.action === "disconnect") {
    if (cfg.AUTH_SECRET) await revoke(await decryptSecret(c.refresh_token_enc, cfg.AUTH_SECRET).catch(() => ""));
    await disconnect(store);
    return json({ ok: true, disconnected: c.email });
  }
  const now = await clockNow(store);
  const r = await sendEmail(store, {
    idempotencyKey: `connection_test:${now.toISOString()}`,
    kind: "connection_test",
    to: c.email,
    subject: "Creator outreach: Gmail connection test",
    body: `This test was sent through the Glowleaf Creator Outreach app from ${c.email}.\n\nIf you can read it, invitations will go out from this inbox and creators' replies will be read from it every minute.`,
    upload_id: null,
    now,
  });
  return json(r.ok ? { ok: true, sent_to: c.email, mode: cfg.EMAIL_MODE } : { ok: false, error: r.blocked }, r.ok ? 200 : 502);
});
