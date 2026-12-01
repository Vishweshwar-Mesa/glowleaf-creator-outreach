import { allowedEmails, SESSION_COOKIE, verifySession } from "./crypto";
import { getConfig } from "@/lib/config";

const cookieValue = (req: Request, name: string) =>
  req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(name + "="))?.slice(name.length + 1);

/** The signed-in manager's email (null if not signed in or not on the allow-list). */
export async function sessionEmail(req: Request): Promise<string | null> {
  const cfg = getConfig();
  const email = await verifySession(cookieValue(req, SESSION_COOKIE), cfg.AUTH_SECRET);
  return email && allowedEmails(cfg.ALLOWED_EMAILS).includes(email) ? email : null;
}

export const redirectUri = (req: Request) => `${new URL(req.url).origin}/api/auth/google/callback`;
export { cookieValue };
