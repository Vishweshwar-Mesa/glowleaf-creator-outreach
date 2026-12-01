import { SESSION_COOKIE } from "@/lib/auth/crypto";

export function GET(req: Request) {
  const r = new Response(null, { status: 302, headers: { location: new URL("/login", req.url).toString() } });
  r.headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0`);
  return r;
}
