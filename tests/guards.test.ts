import { afterEach, describe, expect, it } from "vitest";
import { assertFeeCap, sendEmail, setSender } from "@/lib/email/outbox";
import { withRetry } from "@/lib/retry";
import { setGemini } from "@/lib/services/cost";
import { addCorrection } from "@/lib/services/corrections";
import { freshUpload, reply } from "./helpers";

afterEach(() => {
  setSender(undefined);
  setGemini(undefined);
  delete process.env.DAILY_COST_KILL_INR;
});

describe("G-a fee cap on outbound mail", () => {
  it("throws when any rupee amount exceeds max", () => {
    expect(() => assertFeeCap("Offer: Rs 14,000", 14000)).not.toThrow();
    expect(() => assertFeeCap("Offer: Rs 14,001", 14000)).toThrow();
    expect(() => assertFeeCap("₹20000", 14000)).toThrow();
  });
  it("outbox blocks a creator email above max", async () => {
    const { store } = await freshUpload();
    const [inv] = await store.findInvitationsByInviteId("INV-001");
    const r = await sendEmail(store, { idempotencyKey: "x", kind: "counter", to: inv.creator_email, subject: "[INV-001] x", body: "Rs 99,999", upload_id: inv.upload_id, invitation: inv, now: new Date() });
    expect(r.ok).toBe(false);
  });
});

describe("G-d / G-f outbox", () => {
  it("blocks subject without prefix and dedupes by key", async () => {
    const { store } = await freshUpload();
    const [inv] = await store.findInvitationsByInviteId("INV-001");
    const base = { kind: "reminder" as const, to: inv.creator_email, body: "hi", upload_id: inv.upload_id, invitation: inv, now: new Date() };
    expect((await sendEmail(store, { ...base, idempotencyKey: "a", subject: "no prefix" })).ok).toBe(false);
    const first = await sendEmail(store, { ...base, idempotencyKey: "k1", subject: "[INV-001] hi" });
    const second = await sendEmail(store, { ...base, idempotencyKey: "k1", subject: "[INV-001] hi" });
    expect(first.ok && second.ok && second.duplicate).toBe(true);
  });
});

describe("G-h retry", () => {
  it("1 attempt + 3 retries with 1s/2s/4s, then gives up", async () => {
    const waits: number[] = [];
    const r = await withRetry(async () => { throw new Error("boom"); }, { sleep: async (ms) => void waits.push(ms) });
    expect(r).toMatchObject({ ok: false, attempts: 4 });
    expect(waits).toEqual([1000, 2000, 4000]);
  });
  it("live send failure after retries → ESCALATED", async () => {
    const { store } = await freshUpload();
    setSender(async () => { throw new Error("provider down"); });
    const r = await reply(store, "INV-001", "yes");
    expect(r.status).toBe("ESCALATED");
  }, 20000);
});

describe("G-b / G-i Gemini path", () => {
  it("invalid model output → ESCALATED; every call is cost-logged", async () => {
    const { store } = await freshUpload();
    setGemini(async () => ({ text: '{"intent":"accept","fee":99999,"decision":"CONFIRMED"}', inputTokens: 400, outputTokens: 50 }));
    const r = await reply(store, "INV-001", "great");
    expect(r.status).toBe("ESCALATED");
    const calls = await store.listAiCalls("2000-01-01");
    expect(calls).toHaveLength(1);
    expect(calls[0].cost_inr).toBeGreaterThan(0);
  });
  it("model never receives max_fee", async () => {
    const { store } = await freshUpload();
    let seen = "";
    setGemini(async (_k, text) => { seen = text; return { text: '{"intent":"accept","fee":null,"out_of_brief":false,"out_of_brief_topic":null}', inputTokens: 1, outputTokens: 1 }; });
    await reply(store, "INV-001", "yes please");
    expect(seen).toBe("yes please");
    expect(seen).not.toContain("14000");
  });
  it("kill switch stops AI calls and tells the manager", async () => {
    process.env.DAILY_COST_KILL_INR = "0";
    const { store } = await freshUpload();
    let calls = 0;
    setGemini(async () => { calls++; return { text: "{}", inputTokens: 1, outputTokens: 1 }; });
    const r = await reply(store, "INV-001", "yes");
    expect(calls).toBe(0);
    expect(r.status).toBe("ESCALATED");
    expect((await store.listEmails({ to: "manager@example.com" })).some((e) => e.kind === "cost_kill")).toBe(true);
  });
});

describe("G-k correction-rate kill switch", () => {
  it("halts above 20% with at least 5 decisions", async () => {
    const mk = {
      Creators: Array.from({ length: 5 }, (_, i) => ({ creator_id: `C${i}`, name: `N ${i}`, email: `c${i}@example.com`, niche: "x", standard_fee: 1000, max_fee: 2000 })),
      Invitations: Array.from({ length: 5 }, (_, i) => ({ invite_id: `INV-00${i}`, creator_id: `C${i}`, campaign: "c", deliverables: "d", post_deadline: "2026-12-15", manager_email: "manager@example.com" })),
    };
    const { store } = await freshUpload(mk);
    for (let i = 0; i < 5; i++) await reply(store, `INV-00${i}`, "yes");
    expect(await addCorrection(store, { invite_id: "INV-000", correct_status: "DECLINED" })).toMatchObject({ halted: false });
    expect(await addCorrection(store, { invite_id: "INV-001", correct_status: "DECLINED" })).toMatchObject({ halted: true });
    expect(await store.getSetting("automation_halted")).toBeTruthy();
  });
});
