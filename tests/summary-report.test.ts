import { afterEach, describe, expect, it } from "vitest";
import { setSender } from "@/lib/email/outbox";
import { freshUpload, reply, tick } from "./helpers";

describe("creator emails: one thread, full confirmation", () => {
  it("every creator email shares the thread subject; the confirmation lists every detail", async () => {
    const { store } = await freshUpload();
    await reply(store, "INV-001", "Can you do 12,000?");
    await reply(store, "INV-001", "Yes, confirmed");
    const mails = (await store.listEmails({ invite_id: "INV-001" })).filter((e) => e.kind !== "escalation");
    expect(new Set(mails.map((m) => m.subject))).toEqual(new Set(["[INV-001] Glow Serum Launch collaboration"]));
    const c = mails.find((m) => m.kind === "confirm")!;
    for (const want of ["Confirmed!", "Invite ID: INV-001", "Campaign: Glow Serum Launch", "Deliverables: 1 Reel and 2 Stories", "Post by: 2026-12-15", "Agreed fee: Rs 12,000"]) expect(c.body).toContain(want);
  });
});

describe("manager summary", () => {
  const mode = process.env.EMAIL_MODE;
  afterEach(() => {
    process.env.EMAIL_MODE = mode;
    setSender(undefined);
  });

  it("sandbox (graded): exactly the brief's lines", async () => {
    const { store } = await freshUpload();
    await reply(store, "INV-001", "Yes!");
    await reply(store, "INV-002", "No thanks");
    await tick(store, 1);
    const s = (await store.listEmails()).find((e) => e.kind === "summary")!;
    expect(s.body).toBe("INV-001 | CONFIRMED | 10000\nINV-002 | DECLINED | -");
  });

  it("live: the summary is exactly the brief's lines; a second email has who, campaign, price and the negotiation", async () => {
    process.env.EMAIL_MODE = "live";
    setSender(async () => "sent");
    const { store } = await freshUpload();
    await reply(store, "INV-001", "Can you do 12,000?");
    await reply(store, "INV-001", "Yes, confirmed");
    await reply(store, "INV-002", "No thanks, not for me");
    await tick(store, 0);
    const s = (await store.listEmails()).find((e) => e.kind === "summary")!;
    expect(s.body).toBe("INV-001 | CONFIRMED | 12000\nINV-002 | DECLINED | -");
    const d = (await store.listEmails()).find((e) => e.kind === "summary_details")!;
    expect(d.subject).toBe("Creator outreach: negotiation details");
    for (const want of [
      "Campaign: Glow Serum Launch (post by 2026-12-15)",
      "INV-001 · Riya Kapoor <riya.kapoor@example.com>",
      "Result: CONFIRMED at Rs 12,000",
      "Standard fee Rs 10,000, approved max Rs 14,000",
      "Invited at Rs 10,000",
      'Creator: "Can you do 12,000?"',
      "We offered Rs 12,000 and asked them to confirm",
      "Confirmed at Rs 12,000",
      "Result: DECLINED",
      "TOTALS: 1 confirmed, Rs 12,000 committed (Rs 2,000 under the approved max); 1 declined",
    ]) expect(d.body).toContain(want);
  });
});
