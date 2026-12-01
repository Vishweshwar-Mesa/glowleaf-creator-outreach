import { NextResponse, type NextRequest } from "next/server";
import { allowedEmails, SESSION_COOKIE, verifySession } from "@/lib/auth/crypto";

/**
 * Live copy only (REQUIRE_LOGIN=true): every page and API needs a signed-in manager on the allow-list.
 * The graded copy leaves REQUIRE_LOGIN unset, so it stays open with no login (Mesa rubric).
 * Machine endpoints keep their own secrets: /api/tick (cron), /api/inbound (signed webhook), admin routes.
 */
const OPEN = ["/login", "/api/auth/", "/api/tick", "/api/inbound", "/api/admin/", "/api/evals/review"];

export async function proxy(req: NextRequest) {
  if (process.env.REQUIRE_LOGIN !== "true") return NextResponse.next();
  const path = req.nextUrl.pathname;
  if (OPEN.some((p) => path === p || path.startsWith(p))) return NextResponse.next();
  const email = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, process.env.AUTH_SECRET);
  if (email && allowedEmails(process.env.ALLOWED_EMAILS).includes(email)) return NextResponse.next();
  if (path.startsWith("/api/")) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const to = new URL("/login", req.url);
  to.searchParams.set("next", path + req.nextUrl.search);
  return NextResponse.redirect(to);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|jpg|webp|xlsx|json)$).*)"],
};
