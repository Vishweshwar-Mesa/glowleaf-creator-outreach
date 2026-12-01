import { allowedEmails, SESSION_COOKIE, SESSION_DAYS, signSession } from "@/lib/auth/crypto";
import { cookieValue, redirectUri } from "@/lib/auth/session";
import { getConfig } from "@/lib/config";
import { exchangeCode, GOOGLE_SCOPES, userInfo } from "@/lib/google/oauth";
import { getStore } from "@/lib/store";
import { getConnection, saveConnection } from "@/lib/services/gmail-connection";

const back = (req: Request, path: string, cookies: string[] = []) => {
  const r = new Response(null, { status: 302, headers: { location: new URL(path, req.url).toString() } });
  for (const c of cookies) r.headers.append("set-cookie", c);
  r.headers.append("set-cookie", "glowleaf_oauth=; Path=/api/auth; Max-Age=0");
  return r;
};

/**
 * Step 2: Google sends the user back with a code. Check the state, swap the code for tokens, check the
 * email is allowed, store the Gmail refresh token (encrypted), and start a 7-day session.
 */
export async function GET(req: Request) {
  const cfg = getConfig();
  const u = new URL(req.url);
  const [state, nextEnc] = (cookieValue(req, "glowleaf_oauth") ?? "").split("|");
  const next = decodeURIComponent(nextEnc ?? "") || "/settings";
  if (u.searchParams.get("error")) return back(req, `/login?error=${encodeURIComponent(u.searchParams.get("error")!)}`);
  if (!state || state !== u.searchParams.get("state")) return back(req, "/login?error=state_mismatch");
  if (!cfg.GOOGLE_CLIENT_ID || !cfg.GOOGLE_CLIENT_SECRET || !cfg.AUTH_SECRET) return back(req, "/login?error=not_configured");

  try {
    const tokens = await exchangeCode({ code: u.searchParams.get("code") ?? "", clientId: cfg.GOOGLE_CLIENT_ID, clientSecret: cfg.GOOGLE_CLIENT_SECRET, redirectUri: redirectUri(req) });
    const me = await userInfo(tokens.access_token);
    const email = me.email?.toLowerCase();
    if (!email || !me.email_verified || !allowedEmails(cfg.ALLOWED_EMAILS).includes(email)) return back(req, "/login?error=not_allowed");

    const granted = tokens.scope.split(" ");
    const store = getStore();
    if (tokens.refresh_token) {
      await saveConnection(store, { email, name: me.name ?? null, refresh_token: tokens.refresh_token, scopes: granted, connected_at: new Date().toISOString() });
    } else if (!(await getConnection(store))) {
      return back(req, "/login?error=no_refresh_token");
    }
    const missing = GOOGLE_SCOPES.filter((s) => s.startsWith("https://") && !granted.includes(s));
    const session = await signSession(email, cfg.AUTH_SECRET);
    const cookie = `${SESSION_COOKIE}=${session}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
    return back(req, missing.length ? `/settings?missing=${encodeURIComponent(missing.join(","))}` : next, [cookie]);
  } catch (e) {
    return back(req, `/login?error=${encodeURIComponent((e instanceof Error ? e.message : "sign_in_failed").slice(0, 120))}`);
  }
}
