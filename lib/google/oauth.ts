import { PermanentError } from "@/lib/retry";

/** Google OAuth 2.0 (authorization code flow, server side). No SDK: three HTTPS endpoints. */
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.send", // send invitations from the manager's Gmail
  "https://www.googleapis.com/auth/gmail.readonly", // read creators' replies (never changes the mailbox)
] as const;

type Fetch = typeof fetch;

export function authUrl(o: { clientId: string; redirectUri: string; state: string; loginHint?: string }) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", o.clientId);
  u.searchParams.set("redirect_uri", o.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", GOOGLE_SCOPES.join(" "));
  u.searchParams.set("access_type", "offline"); // refresh token, so replies can be read every minute
  u.searchParams.set("prompt", "consent"); // always return a refresh token
  u.searchParams.set("include_granted_scopes", "true");
  u.searchParams.set("state", o.state);
  if (o.loginHint) u.searchParams.set("login_hint", o.loginHint);
  return u.toString();
}

export interface TokenSet {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  id_token?: string;
}

async function tokenCall(body: Record<string, string>, f: Fetch): Promise<TokenSet> {
  const r = await f("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = `google token ${r.status}: ${j.error ?? ""} ${j.error_description ?? ""}`.trim();
    // invalid_grant = revoked or expired consent (e.g. the 7-day limit of a Testing app): the manager must reconnect.
    throw r.status >= 400 && r.status < 500 ? new PermanentError(msg) : new Error(msg);
  }
  return j as TokenSet;
}

export const exchangeCode = (o: { code: string; clientId: string; clientSecret: string; redirectUri: string }, f: Fetch = fetch) =>
  tokenCall({ code: o.code, client_id: o.clientId, client_secret: o.clientSecret, redirect_uri: o.redirectUri, grant_type: "authorization_code" }, f);

export const refreshAccess = (o: { refreshToken: string; clientId: string; clientSecret: string }, f: Fetch = fetch) =>
  tokenCall({ refresh_token: o.refreshToken, client_id: o.clientId, client_secret: o.clientSecret, grant_type: "refresh_token" }, f);

export async function userInfo(accessToken: string, f: Fetch = fetch): Promise<{ email: string; email_verified: boolean; name?: string }> {
  const r = await f("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${accessToken}` } });
  if (!r.ok) throw new Error(`google userinfo ${r.status}`);
  return r.json();
}

export async function revoke(token: string, f: Fetch = fetch) {
  await f(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => undefined);
}
