import { randomUUID } from "node:crypto";
import { getConfig } from "@/lib/config";
import { advance, dayStartIso, now as clockNow } from "@/lib/clock";
import { costInr } from "@/lib/pricing";
import type { Store } from "@/lib/store/types";
import { createCampaign } from "./campaigns";
import { addCreator } from "./creators";
import { handleReply } from "./replies";
import { runTick } from "./tick";

/**
 * Sample data that shows the product working: a creator bank of fictional Indian micro-creators
 * (every address @example.com, so nothing is ever emailed, even in live mode) and three campaigns at
 * different stages that share creators. Every row is flagged is_sample and shown with a SAMPLE badge.
 */
type C = [name: string, niche: string, city: string, platform: string, followers: number, standard: number, max: number, tags: string];
export const SAMPLE_CREATORS: C[] = [
  ["Aanya Mehta", "Skincare routines", "Mumbai", "Instagram", 48000, 12000, 15000, "oily skin, routines"],
  ["Rohan Iyer", "Men's grooming", "Bengaluru", "Instagram", 31000, 9000, 11000, "men, beard care"],
  ["Simran Kaur", "Clean beauty", "Chandigarh", "Instagram", 62000, 15000, 18000, "vegan, clean"],
  ["Kabir Shah", "Lifestyle", "Mumbai", "Instagram", 39000, 10000, 12000, "city life"],
  ["Meera Pillai", "Dermatology explainers", "Kochi", "YouTube", 120000, 20000, 24000, "science, ingredients"],
  ["Zoya Khan", "Makeup & skin prep", "Delhi", "Instagram", 55000, 14000, 16000, "makeup, primer"],
  ["Arjun Nair", "Fitness & skin", "Pune", "Instagram", 27000, 8000, 10000, "fitness, sweat-proof"],
  ["Ishita Rao", "Budget beauty", "Hyderabad", "Instagram", 22000, 7000, 9000, "budget, dupes"],
  ["Devika Menon", "Ayurvedic skincare", "Chennai", "Instagram", 41000, 11000, 13000, "ayurveda, natural"],
  ["Tara D'Souza", "Travel & sun care", "Goa", "Instagram", 46000, 13000, 15000, "travel, SPF"],
  ["Nikhil Joshi", "Skincare reviews", "Ahmedabad", "YouTube", 38000, 10000, 13000, "reviews, honest"],
  ["Priya Bhatt", "Get-ready-with-me", "Jaipur", "Instagram", 29000, 9000, 12000, "GRWM, college"],
  ["Ananya Bose", "Skin barrier care", "Kolkata", "Instagram", 34000, 10000, 12500, "sensitive skin, barrier"],
  ["Vikram Sethi", "Men's skincare", "Delhi", "YouTube", 72000, 16000, 19000, "men, routines"],
  ["Sneha Kulkarni", "Acne journeys", "Pune", "Instagram", 51000, 13000, 15500, "acne, before-after"],
  ["Farah Siddiqui", "Bridal beauty", "Lucknow", "Instagram", 44000, 12000, 14000, "bridal, glow"],
  ["Karan Malhotra", "Grooming & style", "Gurugram", "Instagram", 36000, 10000, 12000, "style, men"],
  ["Lavanya Reddy", "K-beauty inspired", "Hyderabad", "Instagram", 58000, 14000, 17000, "k-beauty, layering"],
  ["Pooja Agarwal", "Mom & skin", "Indore", "Instagram", 25000, 8000, 9500, "moms, quick routines"],
  ["Aditya Rao", "Science of skincare", "Bengaluru", "YouTube", 95000, 18000, 22000, "chemistry, actives"],
  ["Neha Chawla", "Minimal skincare", "Mumbai", "Instagram", 33000, 9500, 11500, "minimal, 3-step"],
  ["Sahil Verma", "Fitness creator", "Chandigarh", "Instagram", 47000, 12000, 14500, "gym, sunscreen"],
  ["Ritika Das", "Monsoon skin care", "Guwahati", "Instagram", 21000, 7000, 8500, "humidity, monsoon"],
  ["Mansi Patel", "Haircare & scalp", "Surat", "Instagram", 39000, 10000, 12000, "hair, scalp"],
];

const email = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@example.com`;
const handle = (name: string) => "@" + name.toLowerCase().replace(/[^a-z]+/g, "").slice(0, 14) + ".skin";

/** Replies in creators' own words, per campaign, keyed by creator name. */
const NIGHT_CREAM_REPLIES: Record<string, string[]> = {
  "Aanya Mehta": ["Love this one! Yes, I'm in at Rs 12,000."],
  "Meera Pillai": ["I'd need 28k for a dedicated video, my audience trusts my ingredient breakdowns.", "Okay, 24,000 works. Deal."],
  "Devika Menon": ["Would Glowleaf want exclusivity in the night-cream category for 60 days? That changes my rate."],
  "Ananya Bose": ["Yes, count me in!"],
  "Neha Chawla": ["Please stop emailing me, I'm not taking brand deals this quarter."],
  "Pooja Agarwal": ["Thank you, but I'll pass on this one."],
  // Rohan Iyer, Kabir Shah: no reply → reminder → no response
};
const SERUM_REPLIES: Record<string, string[]> = {
  "Aanya Mehta": ["Yes! Happy to do the serum too at 12,000."],
  "Zoya Khan": ["My rate for a reel + stories is usually 15,000. Could you do that?", "Yes, confirmed at 15,000."],
  "Simran Kaur": ["I'd need 22k, engagement is strong this quarter.", "Okay, 18,000 works for me. Deal."],
  "Kabir Shah": ["I'm getting 20k from another brand, so at least 17k.", "Can't go lower than 16k, sorry."],
  "Lavanya Reddy": ["Sure! Do you plan to run my reel as a paid ad / whitelist it? Usage rights are extra."],
  "Ishita Rao": ["hmm maybe, let me see"],
  "Tara D'Souza": ["Could you do Rs 14,000? Sun care is a big part of my content."],
  "Neha Chawla": [], // opted out in the night-cream campaign: declined automatically, never emailed
  // Sneha Kulkarni, Priya Bhatt, Vikram Sethi, Nikhil Joshi: no reply yet
};
const SPF_REPLIES: Record<string, string[]> = {
  "Sahil Verma": ["Yes, sunscreen is in my gym bag anyway. Count me in."],
  "Ritika Das": ["What's the posting deadline? Monsoon content goes live early for me."],
  // others: just invited
};

const NIGHT_CREAM = ["Aanya Mehta", "Rohan Iyer", "Meera Pillai", "Devika Menon", "Ananya Bose", "Kabir Shah", "Neha Chawla", "Pooja Agarwal"];
const SERUM = ["Aanya Mehta", "Zoya Khan", "Simran Kaur", "Kabir Shah", "Lavanya Reddy", "Ishita Rao", "Tara D'Souza", "Sneha Kulkarni", "Priya Bhatt", "Vikram Sethi", "Nikhil Joshi", "Neha Chawla"];
const SPF = ["Tara D'Souza", "Arjun Nair", "Sahil Verma", "Ritika Das", "Karan Malhotra", "Aditya Rao", "Farah Siddiqui", "Simran Kaur"];

export async function seedSample(store: Store, opts: { manager_email?: string; force?: boolean } = {}) {
  if (!opts.force && (await store.listCreators()).length) return { seeded: false, reason: "the creator bank is not empty" };
  if ((await store.listCampaigns()).some((c) => c.is_sample)) return { seeded: false, reason: "sample data is already loaded" };
  const manager = opts.manager_email ?? "brand.manager@example.com";
  const ids = new Map<string, string>();
  for (const [i, [name, niche, city, platform, followers, standard, max, tags]] of SAMPLE_CREATORS.entries()) {
    const r = await addCreator(
      store,
      { code: `GL-C${String(i + 1).padStart(3, "0")}`, name, email: email(name), niche, city, platform, handle: handle(name), followers, standard_fee: standard, max_fee: max, tags },
      { source: "sample", sample: true },
    );
    if (r.ok) ids.set(name, r.creator.id);
  }
  const pick = (names: string[]) => names.map((n) => ids.get(n)!);
  const play = async (replies: Record<string, string[]>, names: string[]) => {
    for (const n of names)
      for (const body of replies[n] ?? []) {
        const inv = (await store.listInvitations()).filter((i) => i.creator_ref === ids.get(n) && !["CONFIRMED", "DECLINED", "NO_RESPONSE", "ESCALATED"].includes(i.status)).at(-1);
        if (inv) await handleReply(store, { invite_id: inv.invite_id, from: inv.creator_email, body }, { sleep: async () => {} });
      }
  };
  const sandbox = getConfig().EMAIL_MODE === "sandbox";
  // The finished campaign is played "yesterday": start the app clock 1 day + 90 min back, so after its
  // timers (90 min) and the day change the clock is exactly real time again (offset 0). Timestamps then
  // match the real clock for anyone checking "within 2 hours" from outside.
  if (sandbox) await advance(store, -(1440 + 90));

  // Campaign 1 (last week, locked): a full cycle, timers run to the end, summary sent.
  await createCampaign(store, { name: "Barrier Repair Night Cream relaunch", product: "Barrier Repair Night Cream", deliverables: "1 Instagram Reel (30-60 s) + 2 Stories with link sticker", post_deadline: "2026-12-10", manager_email: manager, budget_inr: 110000, creator_ids: pick(NIGHT_CREAM) }, { sample: true });
  await play(NIGHT_CREAM_REPLIES, NIGHT_CREAM);
  if (sandbox) {
    await runTick(store, { advanceMinutes: 45 });
    await runTick(store, { advanceMinutes: 45 });
    await runTick(store, { advanceMinutes: 1440 }); // next day for the next campaigns (daily caps)
  }

  // Campaign 2 (running, mid-negotiation) and campaign 3 (just launched, 20 invitations in the day).
  await createCampaign(store, { name: "Vitamin C Glow Serum launch", product: "15% Vitamin C Glow Serum", deliverables: "1 Instagram Reel (30-60 s) + 2 Stories with link sticker", post_deadline: "2026-12-20", manager_email: manager, budget_inr: 180000, creator_ids: pick(SERUM) }, { sample: true });
  await play(SERUM_REPLIES, SERUM);
  await createCampaign(store, { name: "Monsoon SPF 50 launch", product: "Daily Defence Gel Sunscreen SPF 50", deliverables: "1 Instagram Reel + 1 Story, sunscreen reapplication moment", post_deadline: "2026-12-28", manager_email: manager, budget_inr: 95000, creator_ids: pick(SPF) }, { sample: true });
  await play(SPF_REPLIES, SPF);
  const history = await seedCostHistory(store);
  return { seeded: true, creators: ids.size, campaigns: 3, sample_ai_calls: history };
}

/**
 * 29 days of SAMPLE AI-call history before today (about 4 campaigns a month × 12-15 creators,
 * 1-3 replies each), so the cost trends have a shape. Today is never touched: the alert and
 * kill switch only ever see real calls.
 */
export async function seedCostHistory(store: Store, days = 29) {
  const now = await clockNow(store);
  const todayStart = Date.parse(dayStartIso(now));
  let n = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let d = days; d >= 1; d--) {
    const dayStart = todayStart - d * 86400000;
    const weekday = new Date(dayStart + 330 * 60000).getUTCDay();
    const base = weekday === 0 || weekday === 6 ? 4 : 14; // fewer replies at weekends
    const wave = 1 + 0.6 * Math.sin((d / 7) * Math.PI); // campaign launches come in waves
    const calls = Math.max(1, Math.round(base * wave * (0.6 + rnd() * 0.8)));
    for (let k = 0; k < calls; k++) {
      const at = new Date(dayStart + (9 + rnd() * 12) * 3600000); // 9:00-21:00 IST-ish
      const model = rnd() < 0.85 ? "gemini-3.8-flash" : "gemini-3.6-flash";
      const input = 380 + Math.round(rnd() * 260);
      const output = 25 + Math.round(rnd() * 60);
      await store.insertAiCall({ id: randomUUID(), model, input_tokens: input, output_tokens: output, cost_inr: costInr(model, input, output, at), ok: rnd() > 0.03, invitation_id: null, created_at: at.toISOString(), is_sample: true });
      n++;
    }
  }
  return n;
}
