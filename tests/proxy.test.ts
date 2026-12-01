import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { SESSION_COOKIE, signSession } from "@/lib/auth/crypto";

const SECRET = "test-secret-that-is-long-enough-123456";
const req = (path: string, cookie?: string) => new NextRequest(new URL(path, "https://live.example.com"), { headers: cookie ? { cookie } : {} });

describe("login gate (live copy only)", () => {
  const env = { ...process.env };
  afterEach(() => (process.env = { ...env }));

  it("the graded copy (REQUIRE_LOGIN unset) is open", async () => {
    delete process.env.REQUIRE_LOGIN;
    expect((await proxy(req("/campaigns"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("live: pages redirect to /login, APIs answer 401, allow-listed sessions pass, machine endpoints stay reachable", async () => {
    Object.assign(process.env, { REQUIRE_LOGIN: "true", AUTH_SECRET: SECRET, ALLOWED_EMAILS: "manager@example.com" });
    const page = await proxy(req("/campaigns?x=1"));
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toContain("/login?next=%2Fcampaigns%3Fx%3D1");
    expect((await proxy(req("/api/status"))).status).toBe(401);
    const ok = `${SESSION_COOKIE}=${await signSession("manager@example.com", SECRET)}`;
    expect((await proxy(req("/api/status", ok))).headers.get("x-middleware-next")).toBe("1");
    const stranger = `${SESSION_COOKIE}=${await signSession("someone@example.com", SECRET)}`;
    expect((await proxy(req("/", stranger))).status).toBe(307);
    for (const open of ["/login", "/api/auth/google/start", "/api/tick", "/api/inbound"]) expect((await proxy(req(open))).headers.get("x-middleware-next"), open).toBe("1");
  });
});
