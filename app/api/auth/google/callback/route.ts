import { allowedEmails } from "@/lib/auth/crypto";
import { cookieValue, redirectUri } from "@/lib/auth/session";
import { getConfig } from "@/lib/config";
import { exchangeCode, GOOGLE_SCOPES, userInfo } from "@/lib/google/oauth";
import { getStore } from "@/lib/store";
import { getConnection, saveConnection } from "@/lib/services/gmail-connection";

const back = (req: Request, path: string) => {
  const r = new Response(null, { status: 302, headers: { location: new URL(path, req.url).toString() } });
  r.headers.append("set-cookie", "glowleaf_oauth=; Path=/api/auth; Max-Age=0");
  return r;
};

/**
 * Connect Gmail, step 2. Google sends the user back with a code: check the state, swap the code for
 * tokens, check the account is the allowed sending account, and store the refresh token (encrypted).
 * This is not a sign-in: the app has no login; OAuth only lets it send and read email as that account.
 */
export async function GET(req: Request) {
  const cfg = getConfig();
  const u = new URL(req.url);
  const [state, nextEnc] = (cookieValue(req, "glowleaf_oauth") ?? "").split("|");
  const next = decodeURIComponent(nextEnc ?? "") || "/settings";
  const fail = (code: string) => back(req, `/settings?error=${encodeURIComponent(code)}`);
  if (u.searchParams.get("error")) return fail(u.searchParams.get("error")!);
  if (!state || state !== u.searchParams.get("state")) return fail("state_mismatch");
  if (!cfg.GOOGLE_CLIENT_ID || !cfg.GOOGLE_CLIENT_SECRET || !cfg.AUTH_SECRET) return fail("not_configured");

  try {
    const tokens = await exchangeCode({ code: u.searchParams.get("code") ?? "", clientId: cfg.GOOGLE_CLIENT_ID, clientSecret: cfg.GOOGLE_CLIENT_SECRET, redirectUri: redirectUri(req) });
    const me = await userInfo(tokens.access_token);
    const email = me.email?.toLowerCase();
    if (!email || !me.email_verified || !allowedEmails(cfg.ALLOWED_EMAILS).includes(email)) return fail("not_allowed");

    const granted = tokens.scope.split(" ");
    const store = getStore();
    if (tokens.refresh_token) {
      await saveConnection(store, { email, name: me.name ?? null, refresh_token: tokens.refresh_token, scopes: granted, connected_at: new Date().toISOString() });
    } else if (!(await getConnection(store))) {
      return fail("no_refresh_token");
    }
    const missing = GOOGLE_SCOPES.filter((s) => s.startsWith("https://") && !granted.includes(s));
    return back(req, missing.length ? `/settings?missing=${encodeURIComponent(missing.join(","))}` : `${next}${next.includes("?") ? "&" : "?"}connected=1`);
  } catch (e) {
    return fail((e instanceof Error ? e.message : "connect_failed").slice(0, 120));
  }
}
