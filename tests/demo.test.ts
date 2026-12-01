import { describe, expect, it } from "vitest";
import { DEMO_REPLIES, demoRoster } from "@/scripts/demo-data";
import { freshUpload, reply } from "./helpers";

describe("demo data", () => {
  it("is clearly marked and uses example.com only", () => {
    const r = demoRoster();
    expect(r.Invitations.every((i) => i.invite_id.startsWith("INV-DEMO-") && i.campaign.startsWith("[DEMO]"))).toBe(true);
    expect([...r.Creators.map((c) => c.email), ...r.Invitations.map((i) => i.manager_email)].every((e) => e.endsWith("@example.com"))).toBe(true);
  });

  it("plays out to a mix of every outcome", async () => {
    const { store, up } = await freshUpload(demoRoster());
    expect(up.httpStatus).toBe(201);
    for (const [id, body] of DEMO_REPLIES) await reply(store, id, body);
    const by = Object.fromEntries((await store.listInvitations()).map((i) => [i.invite_id, [i.status, i.agreed_fee]]));
    expect(by).toMatchObject({
      "INV-DEMO-001": ["CONFIRMED", 12000],
      "INV-DEMO-002": ["CONFIRMED", 10500],
      "INV-DEMO-003": ["CONFIRMED", 18000],
      "INV-DEMO-004": ["DECLINED", null],
      "INV-DEMO-005": ["ESCALATED", null],
      "INV-DEMO-006": ["ESCALATED", null],
      "INV-DEMO-007": ["DECLINED", null],
      "INV-DEMO-008": ["DECLINED", null],
      "INV-DEMO-009": ["DECLINED", null],
      "INV-DEMO-010": ["COUNTERED", null],
      "INV-DEMO-011": ["INVITED", null],
      "INV-DEMO-012": ["INVITED", null],
    });
  });
});
