import { randomUUID } from "node:crypto";
import { z } from "zod";
import { now as clockNow } from "@/lib/clock";
import type { RawWorkbook } from "@/lib/input/parse";
import type { Store } from "@/lib/store/types";
import type { Creator } from "@/lib/types";

/** The creator bank with each creator's campaigns and outcomes. */
export async function creatorBank(store: Store) {
  const [creators, invs, campaigns] = await Promise.all([store.listCreators(), store.listInvitations(), store.listCampaigns()]);
  const name = new Map(campaigns.map((c) => [c.id, c.name]));
  return Promise.all(
    creators.map(async (c) => {
      const mine = invs.filter((i) => i.creator_ref === c.id || (!i.creator_ref && i.creator_email === c.email));
      const deals = mine.filter((i) => i.status === "CONFIRMED");
      return {
        ...c,
        opted_out: await store.isSuppressed(c.email),
        campaigns: mine.map((i) => ({ campaign_id: i.campaign_id, campaign: i.campaign_id ? name.get(i.campaign_id) ?? i.campaign : i.campaign, invite_id: i.invite_id, status: i.status, agreed_fee: i.agreed_fee })),
        deals: deals.length,
        avg_fee: deals.length ? Math.round(deals.reduce((a, i) => a + (i.agreed_fee ?? 0), 0) / deals.length) : null,
      };
    }),
  );
}

const num = z.preprocess((v) => (typeof v === "string" ? Number(v.replace(/[₹,\s]|rs\.?|inr/gi, "")) : v), z.number().int().positive());
export const NewCreator = z
  .object({
    code: z.string().trim().max(40).optional(),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email(),
    niche: z.string().trim().max(80).default(""),
    city: z.string().trim().max(80).default(""),
    platform: z.string().trim().max(40).default(""),
    handle: z.string().trim().max(80).default(""),
    followers: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), num.nullable()).default(null),
    standard_fee: num,
    max_fee: num,
    tags: z.preprocess((v) => (typeof v === "string" ? v.split(/[,;]/).map((t) => t.trim()).filter(Boolean) : v), z.array(z.string().max(40)).max(12)).default([]),
    notes: z.string().trim().max(1000).default(""),
  })
  .refine((c) => c.max_fee >= c.standard_fee, { message: "max_fee must be ≥ standard_fee", path: ["max_fee"] });
export type NewCreatorInput = z.input<typeof NewCreator>;

async function nextCode(store: Store) {
  const n = (await store.listCreators()).reduce((m, c) => Math.max(m, Number(/^GL-C(\d+)$/.exec(c.code)?.[1] ?? 0)), 0);
  return `GL-C${String(n + 1).padStart(3, "0")}`;
}

export async function addCreator(store: Store, raw: unknown, opts: { source?: Creator["source"]; sample?: boolean } = {}) {
  const parsed = NewCreator.safeParse(raw);
  if (!parsed.success) return { ok: false as const, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "row"}: ${i.message}`) };
  const ts = (await clockNow(store)).toISOString();
  const c = parsed.data;
  const creator = await store.upsertCreator({
    id: randomUUID(), code: c.code || (await nextCode(store)), name: c.name, email: c.email, niche: c.niche, city: c.city, platform: c.platform, handle: c.handle,
    followers: c.followers, standard_fee: c.standard_fee, max_fee: c.max_fee, tags: c.tags, notes: c.notes, source: opts.source ?? "manual", is_sample: !!opts.sample,
    created_at: ts, updated_at: ts,
  });
  return { ok: true as const, creator };
}

/** Import from a marketplace export or spreadsheet: first sheet (or one named "Creators"), one creator per row. */
export async function importCreators(store: Store, wb: RawWorkbook) {
  const sheet = Object.keys(wb.sheets).find((n) => n.toLowerCase() === "creators") ?? Object.keys(wb.sheets)[0];
  const rows = sheet ? wb.sheets[sheet] : [];
  const norm = (r: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase().replace(/\s+/g, "_").replace(/^creator_id$/, "code"), v ?? ""]));
  let added = 0;
  const errors: string[] = [];
  for (const [i, r] of rows.entries()) {
    const out = await addCreator(store, norm(r as Record<string, unknown>), { source: "import" });
    if (out.ok) added++;
    else errors.push(`row ${i + 2}: ${out.errors.join("; ")}`);
  }
  return { added, errors, sheet: sheet ?? null };
}
