import { getConfig } from "@/lib/config";
import { authUrl } from "@/lib/google/oauth";
import { redirectUri } from "@/lib/auth/session";
import { json } from "@/lib/http";

/** Connect Gmail, step 1: a one-time state in a short-lived cookie, then Google's consent screen. (Not a login.) */
export function GET(req: Request) {
  const cfg = getConfig();
  if (!cfg.GOOGLE_CLIENT_ID || !cfg.GOOGLE_CLIENT_SECRET || !cfg.AUTH_SECRET) return json({ error: "Google sign-in is not configured on this deployment." }, 503);
  const next = new URL(req.url).searchParams.get("next") ?? "/settings";
  const state = crypto.randomUUID();
  const res = Response.redirect(authUrl({ clientId: cfg.GOOGLE_CLIENT_ID, redirectUri: redirectUri(req), state, loginHint: cfg.ALLOWED_EMAILS?.split(",")[0]?.trim() }), 302);
  const r = new Response(null, { status: 302, headers: res.headers });
  r.headers.append("set-cookie", `glowleaf_oauth=${state}|${encodeURIComponent(next.startsWith("/") ? next : "/settings")}; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  return r;
}
