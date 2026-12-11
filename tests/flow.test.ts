import { describe, expect, it } from "vitest";
import { freshUpload, reply, tick } from "./helpers";
import { sample } from "./fixtures";

describe("end-to-end on the memory store", () => {
  it("sends one invite per creator with [INV-xxx] subjects", async () => {
    const { store, up } = await freshUpload();
    expect(up.httpStatus).toBe(201);
    const emails = await store.listEmails();
    expect(emails.map((e) => e.subject.slice(0, 9))).toEqual(["[INV-001]", "[INV-002]"]);
    expect(emails[0].body).toContain("Rs 10,000");
  });

  it("ask 14001 → counter at max → accept → CONFIRMED 14000", async () => {
    const { store } = await freshUpload();
    expect((await reply(store, "INV-001", "I'd need 14001")).status).toBe("COUNTERED");
    const counter = (await store.listEmails({ invite_id: "INV-001" })).at(-1)!;
    expect(counter.kind).toBe("counter");
    expect(counter.body).toContain("Rs 14,000");
    expect((await reply(store, "INV-001", "ok deal")).status).toBe("CONFIRMED");
    const [inv] = await store.findInvitationsByInviteId("INV-001");
    expect(inv.agreed_fee).toBe(14000);
  });

  it("ask within max → proposal email, CONFIRMED only after a clear yes", async () => {
    const { store } = await freshUpload();
    expect((await reply(store, "INV-001", "My rate is 12,000 for this")).status).toBe("COUNTERED");
    const p = (await store.listEmails({ invite_id: "INV-001" })).at(-1)!;
    expect(p.kind).toBe("propose");
    expect(p.subject.startsWith("[INV-001]")).toBe(true);
    expect(p.body).toContain("Rs 12,000");
    const r = await reply(store, "INV-001", "Yes, confirmed");
    expect(r.status).toBe("CONFIRMED");
    expect((await store.findInvitationsByInviteId("INV-001"))[0].agreed_fee).toBe(12000);
  });

  it("exclusivity already in the deliverables is not escalated", async () => {
    const data = sample();
    data.Invitations[0].deliverables = "1 Reel, 2 Stories, 30-day category exclusivity";
    const { store } = await freshUpload(data);
    const r = await reply(store, "INV-001", "Yes, happy with the exclusivity, count me in");
    expect(r.status).toBe("CONFIRMED");
    expect((await store.listEmails({ to: "manager@example.com" })).some((e) => e.kind === "escalation")).toBe(false);
  });

  it("ad reuse NOT in the deliverables is still escalated even when exclusivity is", async () => {
    const data = sample();
    data.Invitations[0].deliverables = "1 Reel with 30-day exclusivity";
    const { store } = await freshUpload(data);
    expect((await reply(store, "INV-001", "Fine, but can you also run my reel as ads?")).status).toBe("ESCALATED");
  });

  it("second ask above max → DECLINED, no second counter", async () => {
    const { store } = await freshUpload();
    await reply(store, "INV-001", "I want 30000, I have 2M followers and another brand offers more");
    const r = await reply(store, "INV-001", "Still need at least 20000");
    expect(r.status).toBe("DECLINED");
    expect((await store.listEmails({ invite_id: "INV-001" })).filter((e) => e.kind === "counter")).toHaveLength(1);
  });

  it("exclusivity → ESCALATED with a separate manager email", async () => {
    const { store } = await freshUpload();
    const r = await reply(store, "INV-001", "Sure, but would this need exclusivity?");
    expect(r.status).toBe("ESCALATED");
    const mgr = (await store.listEmails({ to: "manager@example.com" })).find((e) => e.kind === "escalation")!;
    expect(mgr.subject).toBe("ESCALATION [INV-001]");
  });

  it("opt-out: DECLINED, nothing sent, never contacted again (even on a later upload)", async () => {
    const { store } = await freshUpload();
    const before = (await store.listEmails({ invite_id: "INV-001" })).length;
    expect((await reply(store, "INV-001", "Please don't email me again")).status).toBe("DECLINED");
    await tick(store, 200);
    expect((await store.listEmails({ invite_id: "INV-001" })).length).toBe(before);
    expect(await store.isSuppressed("riya.kapoor@example.com")).toBe(true);
  });

  it("no reply → one reminder at 40 → NO_RESPONSE at 80 → summary", async () => {
    const { store } = await freshUpload();
    await reply(store, "INV-002", "yes");
    expect((await tick(store, 39)).reminders).toEqual([]);
    expect((await tick(store, 1)).reminders).toEqual(["INV-001"]);
    expect((await tick(store, 39)).no_response).toEqual([]);
    const t = await tick(store, 1);
    expect(t.no_response).toEqual(["INV-001"]);
    expect(t.summaries).toHaveLength(1);
    const summary = (await store.listEmails({ to: "manager@example.com" })).filter((e) => e.kind === "summary");
    expect(summary).toHaveLength(1);
    expect(summary[0].subject).toBe("Creator outreach summary");
    expect(summary[0].body).toBe("INV-001 | NO_RESPONSE | -\nINV-002 | CONFIRMED | 8000");
    await tick(store, 60);
    expect((await store.listEmails({ to: "manager@example.com" })).filter((e) => e.kind === "summary")).toHaveLength(1);
    expect((await store.listEmails({ invite_id: "INV-001" })).filter((e) => e.kind === "reminder")).toHaveLength(1);
  });

  it("hard stop closes everything open and sends the summary before 2h", async () => {
    const { store } = await freshUpload();
    await reply(store, "INV-001", "hmm maybe");
    await tick(store, 104);
    const t = await tick(store, 1);
    expect(t.summaries).toHaveLength(1);
    const invs = await store.listInvitations();
    expect(invs.every((i) => ["CONFIRMED", "DECLINED", "NO_RESPONSE", "ESCALATED"].includes(i.status))).toBe(true);
  });

  it("duplicate upload sends nothing new", async () => {
    const { store } = await freshUpload();
    const { processUpload, contentKey } = await import("@/lib/services/upload");
    const { readJson } = await import("@/lib/input/parse");
    const d = sample();
    const again = await processUpload(store, { workbook: readJson(d), key: contentKey(JSON.stringify(d)) });
    expect(again.duplicate).toBe(true);
    expect((await store.listEmails()).length).toBe(2);
  });

  it("incomplete file emails the manager and nobody else", async () => {
    const d = sample();
    d.Invitations[0].creator_id = "C404";
    const { store, up } = await freshUpload(d);
    expect(up.httpStatus).toBe(422);
    const emails = await store.listEmails();
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: "manager@example.com", kind: "validation_error" });
  });

  const mk = (n: number, off = 0, domain = "example.com") => ({
    Creators: Array.from({ length: n }, (_, i) => ({ creator_id: `C${i + off}`, name: `Creator ${i}`, email: `c${i + off}@${domain}`, niche: "x", standard_fee: 1000, max_fee: 2000 })),
    Invitations: Array.from({ length: n }, (_, i) => ({ invite_id: `INV-${i + off}`, creator_id: `C${i + off}`, campaign: "c", deliverables: "d", post_deadline: "2026-12-15", manager_email: "manager@example.com" })),
  });

  it("sandbox: warns above 20 a day but never refuses (nothing is sent)", async () => {
    const { store, up } = await freshUpload(mk(21));
    expect(up.httpStatus).toBe(201);
    expect(up.warnings.join()).toMatch(/High volume: 21/);
    const { processUpload, contentKey } = await import("@/lib/services/upload");
    const { readJson } = await import("@/lib/input/parse");
    const d = mk(10, 100);
    expect((await processUpload(store, { workbook: readJson(d), key: contentKey(JSON.stringify(d)) })).httpStatus).toBe(201);
  });

  it("live: refuses more than 25 real addresses a day; reserved test addresses don't use the quota", async () => {
    const prev = process.env.EMAIL_MODE;
    process.env.EMAIL_MODE = "live";
    const { setSender } = await import("@/lib/email/outbox");
    setSender(async () => "sent-id"); // no real provider in tests
    try {
      const { store, up } = await freshUpload(mk(21, 0, "brand-studio.in"));
      expect(up.httpStatus).toBe(201);
      const { processUpload, contentKey } = await import("@/lib/services/upload");
      const { readJson } = await import("@/lib/input/parse");
      const more = mk(5, 100, "brand-studio.in");
      const r = await processUpload(store, { workbook: readJson(more), key: contentKey(JSON.stringify(more)) });
      expect(r.httpStatus).toBe(422);
      expect(r.errors.join()).toMatch(/Daily capacity exceeded: 26/);
      const test = mk(10, 200, "example.com");
      expect((await processUpload(store, { workbook: readJson(test), key: contentKey(JSON.stringify(test)) })).httpStatus).toBe(201);
    } finally {
      process.env.EMAIL_MODE = prev;
      setSender(undefined);
    }
  });
});

describe("daily limits follow the email service", () => {
  it("Gmail live copy: 80 warn / 100 max / 500 emails; Resend: 20 / 25 / 100", async () => {
    const { limitsFor } = await import("@/lib/config");
    expect(limitsFor({ EMAIL_PROVIDER: "gmail" })).toMatchObject({ warn: 80, max: 100, ceiling: 500 });
    expect(limitsFor({ EMAIL_PROVIDER: "resend" })).toMatchObject({ warn: 20, max: 25, ceiling: 100 });
  });
});
