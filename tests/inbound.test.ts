import { describe, expect, it } from "vitest";
import { bareAddress, handleInbound } from "@/lib/services/inbound";
import { freshUpload } from "./helpers";

const mail = (o: Partial<{ from: string; subject: string; text: string | null; html: string | null; message_id: string }>) => ({
  id: "re_1",
  from: "Riya Kapoor <riya.kapoor@example.com>",
  subject: "Re: [INV-001] Collaboration invite from Glowleaf",
  text: "Yes, happy to do it!\n\nOn Mon, Glowleaf wrote:\n> Hi Riya",
  html: null,
  message_id: "<abc@mail.example.com>",
  ...o,
});

describe("real email replies (Resend inbound)", () => {
  it("parses display-name addresses", () => expect(bareAddress("Riya <Riya.Kapoor@Example.com>")).toBe("riya.kapoor@example.com"));

  it("a creator's emailed yes confirms the deal (quoted text ignored)", async () => {
    const { store } = await freshUpload();
    const r = await handleInbound(store, mail({}));
    expect(r.status).toBe("CONFIRMED");
  });

  it("the same email delivered twice acts once", async () => {
    const { store } = await freshUpload();
    await handleInbound(store, mail({}));
    expect((await handleInbound(store, mail({}))).duplicate).toBe(true);
    expect((await store.listEmails({ invite_id: "INV-001" })).filter((e) => e.kind === "confirm")).toHaveLength(1);
  });

  it("the manager answering an escalation email is not treated as the creator", async () => {
    const { store } = await freshUpload();
    const r = await handleInbound(store, mail({ from: "manager@example.com", subject: "Re: ESCALATION [INV-001]", text: "Yes, approve exclusivity" }));
    expect(r.ignored).toMatch(/manager email thread|not this invitation's creator/);
    expect((await store.findInvitationsByInviteId("INV-001"))[0].status).toBe("INVITED");
  });

  it("no invite ID in the subject → ignored and logged", async () => {
    const { store } = await freshUpload();
    expect((await handleInbound(store, mail({ subject: "hello" }))).ignored).toMatch(/no \[INV-xxx\]/);
    expect((await store.listEvents()).some((e) => e.type === "inbound_ignored")).toBe(true);
  });

  it("HTML-only replies are read as text", async () => {
    const { store } = await freshUpload();
    const r = await handleInbound(store, mail({ text: null, html: "<p>Please don&#39;t email me again.</p><p>Thanks</p>" }));
    expect(r.status).toBe("DECLINED");
  });
});

import { isReservedAddress } from "@/lib/email/outbox";
describe("live mode safety", () => {
  it("reserved test domains are never sent to the provider", () => {
    for (const a of ["x@example.com", "m@mail.example.org", "a@b.test", "a@b.invalid"]) expect(isReservedAddress(a), a).toBe(true);
    for (const a of ["creator@brand-studio.in", "x@examples.com", "m@glowleaf.in"]) expect(isReservedAddress(a), a).toBe(false);
  });
});
