import { decryptSecret, encryptSecret } from "@/lib/auth/crypto";
import { getConfig } from "@/lib/config";
import { refreshAccess } from "@/lib/google/oauth";
import { PermanentError } from "@/lib/retry";
import type { Store } from "@/lib/store/types";

/** The manager's Gmail connection, stored in settings with the refresh token encrypted (AES-GCM). */
export interface GmailConnection {
  email: string;
  name: string | null;
  refresh_token_enc: string;
  scopes: string[];
  connected_at: string;
  last_error: string | null;
  last_polled_at: string | null;
}
const KEY = "gmail_connection";

export const getConnection = (store: Store) => store.getSetting<GmailConnection>(KEY);

export async function saveConnection(store: Store, c: Omit<GmailConnection, "refresh_token_enc" | "last_error" | "last_polled_at"> & { refresh_token: string }) {
  const secret = getConfig().AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  const { refresh_token, ...rest } = c;
  await store.setSetting(KEY, { ...rest, refresh_token_enc: await encryptSecret(refresh_token, secret), last_error: null, last_polled_at: null } satisfies GmailConnection);
}

export async function patchConnection(store: Store, patch: Partial<GmailConnection>) {
  const cur = await getConnection(store);
  if (cur) await store.setSetting(KEY, { ...cur, ...patch });
}

export const disconnect = (store: Store) => store.setSetting(KEY, null);

/** Short-lived access token, cached in memory until a minute before it expires. */
const cache = new Map<string, { token: string; until: number }>();

export async function accessToken(store: Store, fetchFn: typeof fetch = fetch): Promise<{ token: string; email: string }> {
  const cfg = getConfig();
  const c = await getConnection(store);
  if (!c) throw new PermanentError("Gmail is not connected (Settings → Connect Gmail).");
  const hit = cache.get(c.email);
  if (hit && hit.until > Date.now()) return { token: hit.token, email: c.email };
  if (!cfg.GOOGLE_CLIENT_ID || !cfg.GOOGLE_CLIENT_SECRET || !cfg.AUTH_SECRET) throw new PermanentError("Google OAuth is not configured.");
  try {
    const t = await refreshAccess({ refreshToken: await decryptSecret(c.refresh_token_enc, cfg.AUTH_SECRET), clientId: cfg.GOOGLE_CLIENT_ID, clientSecret: cfg.GOOGLE_CLIENT_SECRET }, fetchFn);
    cache.set(c.email, { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 });
    if (c.last_error) await patchConnection(store, { last_error: null });
    return { token: t.access_token, email: c.email };
  } catch (e) {
    await patchConnection(store, { last_error: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
    throw e;
  }
}

/** Tests only. */
export const clearTokenCache = () => cache.clear();
