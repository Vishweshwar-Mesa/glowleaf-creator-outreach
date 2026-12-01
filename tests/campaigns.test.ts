import { describe, expect, it } from "vitest";
import { campaignSummaries, createCampaign, nextInviteIds } from "@/lib/services/campaigns";
import { addCreator, creatorBank, importCreators } from "@/lib/services/creators";
import { readJson } from "@/lib/input/parse";
import { MemoryStore } from "@/lib/store/memory";
import { setStore } from "@/lib/store";
import { freshUpload, reply } from "./helpers";

async function bank(store: MemoryStore, n: number) {
  const ids: string[] = [];
  for (let i = 1; i <= n; i++) {
    const r = await addCreator(store, { name: `Creator ${i}`, email: `c${i}@example.com`, niche: "Skincare", standard_fee: 10000, max_fee: 14000 });
    if (r.ok) ids.push(r.creator.id);
  }
  return ids;
}

describe("creator bank and multiple campaigns", () => {
  it("an Excel upload fills the bank and creates the campaign", async () => {
    const { store } = await freshUpload();
    expect((await store.listCreators()).map((c) => c.email).sort()).toEqual(["aman.shah@example.com", "riya.kapoor@example.com"].sort());
    const [c] = await campaignSummaries(store);
    expect(c).toMatchObject({ name: "Glow Serum Launch", phase: "Collecting replies" });
    expect(c.stats.total).toBe(2);
  });

  it("one creator can be in two campaigns; each invitation lives in its own campaign", async () => {
    const store = new MemoryStore();
    setStore(store);
    const ids = await bank(store, 3);
    const a = await createCampaign(store, { name: "SPF launch", product: "SPF 50", deliverables: "1 Reel", post_deadline: "2026-12-20", manager_email: "manager@example.com", budget_inr: 50000, creator_ids: ids.slice(0, 2) });
    const b = await createCampaign(store, { name: "Night cream", product: "", deliverables: "2 Stories", post_deadline: "2026-12-22", manager_email: "manager@example.com", budget_inr: null, creator_ids: ids.slice(1) });
    expect(a.httpStatus).toBe(201);
    expect(b.httpStatus).toBe(201);
    expect(b.invitations.map((i) => i.invite_id)).toEqual(["INV-003", "INV-004"]); // numbering continues
    const both = (await creatorBank(store)).find((c) => c.email === "c2@example.com")!;
    expect(both.campaigns.map((x) => x.campaign).sort()).toEqual(["Night cream", "SPF launch"]);
    // A reply in campaign A does not touch campaign B.
    await reply(store, "INV-002", "Yes, count me in");
    const sums = await campaignSummaries(store);
    expect(sums.find((s) => s.name === "SPF launch")!.stats.confirmed).toBe(1);
    expect(sums.find((s) => s.name === "Night cream")!.stats.confirmed).toBe(0);
  });

  it("adding creators to an existing campaign skips those already in it", async () => {
    const store = new MemoryStore();
    setStore(store);
    const ids = await bank(store, 3);
    const base = { name: "SPF launch", product: "", deliverables: "1 Reel", post_deadline: "2026-12-20", manager_email: "manager@example.com", budget_inr: null };
    await createCampaign(store, { ...base, creator_ids: ids.slice(0, 2) });
    const again = await createCampaign(store, { ...base, creator_ids: ids });
    expect(again.invitations.map((i) => i.creator_name)).toEqual(["Creator 3"]);
    expect((await createCampaign(store, { ...base, creator_ids: ids })).httpStatus).toBe(409);
  });

  it("an opted-out creator stays opted out in every later campaign", async () => {
    const store = new MemoryStore();
    setStore(store);
    const ids = await bank(store, 1);
    await createCampaign(store, { name: "A", product: "", deliverables: "1 Reel", post_deadline: "2026-12-20", manager_email: "manager@example.com", budget_inr: null, creator_ids: ids });
    await reply(store, "INV-001", "Please stop emailing me");
    const b = await createCampaign(store, { name: "Campaign B", product: "", deliverables: "1 Reel", post_deadline: "2026-12-20", manager_email: "manager@example.com", budget_inr: null, creator_ids: ids });
    expect(b.invitations[0].status).toBe("DECLINED");
    expect((await creatorBank(store))[0].opted_out).toBe(true);
  });

  it("import: marketplace-style columns, bad rows reported, good rows kept", async () => {
    const store = new MemoryStore();
    const wb = readJson({ Creators: [
      { Name: "Asha Rao", Email: "asha@example.com", Niche: "Haircare", "Standard fee": "₹8,000", "Max fee": "10000", Platform: "Instagram", Followers: "42000", Tags: "hair, vegan" },
      { Name: "No Email", Email: "", "Standard fee": 5000, "Max fee": 6000 },
    ] });
    const out = await importCreators(store, wb);
    expect(out.added).toBe(1);
    expect(out.errors[0]).toMatch(/row 3: email/);
    const [c] = await store.listCreators();
    expect(c).toMatchObject({ standard_fee: 8000, max_fee: 10000, followers: 42000, tags: ["hair", "vegan"], source: "import", code: "GL-C001" });
  });

  it("invite IDs continue from the highest numeric ID", async () => {
    const { store } = await freshUpload();
    expect(await nextInviteIds(store, 2)).toEqual(["INV-003", "INV-004"]);
  });
});
