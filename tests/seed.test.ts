import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store/memory";
import { setStore } from "@/lib/store";
import { campaignSummaries } from "@/lib/services/campaigns";
import { creatorBank } from "@/lib/services/creators";
import { seedSample, SAMPLE_CREATORS } from "@/lib/services/seed";

describe("sample data", () => {
  it("seeds a marked creator bank and three campaigns at different stages, sharing creators", async () => {
    const store = new MemoryStore();
    setStore(store);
    expect(await seedSample(store)).toMatchObject({ seeded: true, creators: SAMPLE_CREATORS.length, campaigns: 3 });
    const bank = await creatorBank(store);
    expect(bank.every((c) => c.is_sample && c.email.endsWith("@example.com"))).toBe(true);
    expect(bank.find((c) => c.name === "Aanya Mehta")!.campaigns).toHaveLength(2); // in two campaigns
    expect(bank.find((c) => c.name === "Neha Chawla")!.opted_out).toBe(true);

    const by = Object.fromEntries((await campaignSummaries(store)).map((c) => [c.name, c]));
    const night = by["Barrier Repair Night Cream relaunch"];
    expect(night.phase).not.toBe("Collecting replies"); // ran to completion
    expect(night.stats).toMatchObject({ total: 8, confirmed: 3, escalated: 1, no_response: 2, declined: 2 });
    const serum = by["Vitamin C Glow Serum launch"];
    expect(serum.phase).toBe("Collecting replies");
    expect(serum.stats).toMatchObject({ total: 12, confirmed: 3, escalated: 1 });
    expect(by["Monsoon SPF 50 launch"].stats.total).toBe(8);
    expect((await store.listInvitations()).every((i) => /^INV-\d{3}$/.test(i.invite_id))).toBe(true);
    // Summary went out for the finished campaign, exactly once.
    expect((await store.listEmails()).filter((e) => e.kind === "summary")).toHaveLength(1);
    // The app clock ends at real time (no lasting offset).
    expect((await store.getSetting<number>("clock_offset_min")) ?? 0).toBe(0);
  });

  it("does nothing when the bank already has creators", async () => {
    const store = new MemoryStore();
    setStore(store);
    await seedSample(store);
    expect((await seedSample(store)).seeded).toBe(false);
  });
});

describe("sample cost history", () => {
  it("backfills earlier days only, flagged, so today's alert and kill switch stay real", async () => {
    const { seedCostHistory } = await import("@/lib/services/seed");
    const { costSnapshot } = await import("@/lib/services/cost");
    const { now } = await import("@/lib/clock");
    const store = new MemoryStore();
    setStore(store);
    const n = await seedCostHistory(store);
    expect(n).toBeGreaterThan(100);
    const calls = await store.listAiCalls("2000-01-01");
    expect(calls.every((c) => c.is_sample)).toBe(true);
    const snap = await costSnapshot(store, await now(store));
    expect(snap.calls_today).toBe(0);
    expect(snap.spend_today_inr).toBe(0);
  });
});
