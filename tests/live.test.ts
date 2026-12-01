import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, signSession, verifySession } from "@/lib/auth/crypto";
import { buildRaw, OUTBOUND_HEADER } from "@/lib/google/gmail";
import { precheck } from "@/lib/labeler/precheck";
import { handleInbound } from "@/lib/services/inbound";
import { clearTokenCache, getConnection, saveConnection } from "@/lib/services/gmail-connection";
import { pollGmail } from "@/lib/services/gmail-inbound";
import { freshUpload } from "./helpers";

const SECRET = "test-secret-that-is-long-enough-123456";

describe("sessions and secrets", () => {
  it("a signed session verifies; tampered or expired ones don't", async () => {
    const t = await signSession("Manager@Example.com", SECRET);
    expect(await verifySession(t, SECRET)).toBe("manager@example.com");
    expect(await verifySession(t.replace(/.$/, (c) => (c === "A" ? "B" : "A")), SECRET)).toBeNull();
    expect(await verifySession(t, "another-secret")).toBeNull();
    expect(await verifySession(t, SECRET, Date.now() + 8 * 86400000)).toBeNull();
    expect(await verifySession(undefined, SECRET)).toBeNull();
  });
  it("the Gmail refresh token is stored encrypted", async () => {
    const box = await encryptSecret("1//refresh-token", SECRET);
    expect(box).not.toContain("refresh");
    expect(await decryptSecret(box, SECRET)).toBe("1//refresh-token");
  });
});

describe("Gmail message format", () => {
  it("plain text, UTF-8, our marker header, base64url", () => {
    const raw = buildRaw({ from: "Glowleaf Partnerships <manager@example.com>", to: "a@example.com", subject: "[INV-001] Hello ₹", body: "Fee Rs 12,000 ✓", tag: "k1" });
    const text = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    expect(text).toContain(`${OUTBOUND_HEADER}: k1`);
    expect(text).toMatch(/Subject: =\?UTF-8\?B\?/);
    expect(raw).not.toMatch(/[+/=]/);
  });
});

describe("opt-out by replying STOP", () => {
  it.each(["STOP", "stop.", "Unsubscribe", "STOP\n\nOn Mon, Glowleaf wrote:"])("%j opts out", (t) => expect(precheck(t).optOut).toBe(true));
  it("a sentence starting with stop is not an opt-out on its own", () => expect(precheck("Stop worrying, I'm in!").optOut).toBe(false));
});

describe("reading replies from Gmail (live mode)", () => {
  const env = { ...process.env };
  beforeEach(() => {
    Object.assign(process.env, { EMAIL_MODE: "live", EMAIL_PROVIDER: "gmail", AUTH_SECRET: SECRET, GOOGLE_CLIENT_ID: "cid", GOOGLE_CLIENT_SECRET: "csecret" });
    clearTokenCache();
  });
  afterEach(() => {
    process.env = { ...env };
  });

  const msg = (id: string, from: string, subject: string, text: string, ours = false) => ({
    id, threadId: "t" + id,
    payload: { mimeType: "multipart/alternative", headers: [{ name: "From", value: from }, { name: "Subject", value: subject }, { name: "Message-ID", value: `<${id}@mail.example.com>` }, ...(ours ? [{ name: OUTBOUND_HEADER, value: "x" }] : [])],
      parts: [{ mimeType: "text/plain", body: { data: Buffer.from(text).toString("base64url") } }] },
  });

  it("handles a creator's reply once, skips our own emails and the manager's threads", async () => {
    const { store } = await freshUpload();
    await saveConnection(store, { email: "manager@example.com", name: "M", refresh_token: "1//rt", scopes: [], connected_at: new Date().toISOString() });
    const inbox: Record<string, unknown> = {
      m1: msg("m1", "Glowleaf Partnerships <manager@example.com>", "[INV-001] Collaboration invite", "Hi", true),
      m2: msg("m2", "Riya Kapoor <riya.kapoor@example.com>", "Re: [INV-001] Collaboration invite", "Yes, happy to do it!\n\nOn Mon wrote:\n> Hi"),
      m3: msg("m3", "manager@example.com", "Re: ESCALATION [INV-002]", "approve it"),
      m4: msg("m4", "someone@else.com", "Re: [INV-002] Collaboration invite", "yes"),
    };
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      if (url.includes("oauth2.googleapis.com/token")) return Response.json({ access_token: "at", expires_in: 3600, scope: "" });
      if (url.includes("/messages?")) return Response.json({ messages: Object.keys(inbox).reverse().map((id) => ({ id })) });
      const id = url.split("/messages/")[1].split("?")[0];
      return Response.json(inbox[id]);
    }) as typeof fetch;

    const r = await pollGmail(store, fake);
    expect(r.handled).toBe(3); // m2 handled, m3 + m4 logged and ignored; m1 is ours
    const [inv1] = await store.findInvitationsByInviteId("INV-001");
    const [inv2] = await store.findInvitationsByInviteId("INV-002");
    expect(inv1.status).toBe("CONFIRMED");
    expect(inv2.status).toBe("INVITED");
    // Second poll: nothing new is fetched in full.
    const before = calls.filter((c) => c.includes("format=full")).length;
    await pollGmail(store, fake);
    expect(calls.filter((c) => c.includes("format=full")).length).toBe(before);
    expect((await getConnection(store))?.last_polled_at).toBeTruthy();
  });

  it("a revoked Google consent is recorded so the manager can reconnect", async () => {
    const { store } = await freshUpload();
    await saveConnection(store, { email: "manager@example.com", name: null, refresh_token: "1//rt", scopes: [], connected_at: new Date().toISOString() });
    const fake = (async () => Response.json({ error: "invalid_grant", error_description: "Token has been expired or revoked." }, { status: 400 })) as unknown as typeof fetch;
    await expect(pollGmail(store, fake)).rejects.toThrow(/invalid_grant/);
    expect((await getConnection(store))?.last_error).toMatch(/invalid_grant/);
  });
});

describe("plus-address test creators", () => {
  it("a reply from the main inbox matches the '+' creator on that invitation", async () => {
    const data = (await import("./fixtures")).sample();
    data.Creators[0].email = "vishu+riya@example.com";
    const { store } = await freshUpload(data);
    const r = await handleInbound(store, { id: "x", from: "Vishu <vishu@example.com>", subject: "Re: [INV-001] Collaboration invite", text: "Yes, count me in", html: null, message_id: "<p1@x>" });
    expect(r.status).toBe("CONFIRMED");
  });
});
