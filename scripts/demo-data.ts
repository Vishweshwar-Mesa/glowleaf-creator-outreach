/**
 * DEMO data: a realistic Glowleaf roster in the Mesa template shape (Creators + Invitations sheets).
 * Everything is marked as demo: invite IDs are INV-DEMO-xxx, the campaign starts with "[DEMO]",
 * and every address is @example.com (no real people).
 */
export const DEMO_CAMPAIGN = "[DEMO] Vitamin C Glow Serum launch";
export const DEMO_MANAGER = "brand.manager@example.com";

const creators = [
  ["GL-C01", "Aanya Mehta", "Skincare routines", 12000, 15000],
  ["GL-C02", "Rohan Iyer", "Men's grooming", 9000, 11000],
  ["GL-C03", "Simran Kaur", "Clean beauty", 15000, 18000],
  ["GL-C04", "Kabir Shah", "Lifestyle, Mumbai", 10000, 12000],
  ["GL-C05", "Meera Pillai", "Dermatology explainers", 20000, 24000],
  ["GL-C06", "Zoya Khan", "Makeup & skin prep", 14000, 16000],
  ["GL-C07", "Arjun Nair", "Fitness & skin", 8000, 10000],
  ["GL-C08", "Ishita Rao", "Budget beauty", 7000, 9000],
  ["GL-C09", "Devika Menon", "Ayurvedic skincare", 11000, 13000],
  ["GL-C10", "Tara D'Souza", "Travel & sun care", 13000, 15000],
  ["GL-C11", "Nikhil Joshi", "Skincare reviews", 10000, 13000],
  ["GL-C12", "Priya Bhatt", "Get-ready-with-me", 9000, 12000],
] as const;

export function demoRoster() {
  return {
    Creators: creators.map(([creator_id, name, niche, standard_fee, max_fee]) => ({
      creator_id,
      name,
      email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
      niche,
      standard_fee,
      max_fee,
    })),
    Invitations: creators.map(([creator_id], i) => ({
      invite_id: `INV-DEMO-${String(i + 1).padStart(3, "0")}`,
      creator_id,
      campaign: DEMO_CAMPAIGN,
      deliverables: "1 Instagram Reel (30-60 s) + 2 Stories with link sticker",
      post_deadline: "2026-12-20",
      manager_email: DEMO_MANAGER,
    })),
  };
}

/** Creator replies in their own words. Some invitations are left without a reply so timers can be seen working. */
export const DEMO_REPLIES: Array<[string, string]> = [
  ["INV-DEMO-001", "Hi! Love Glowleaf, yes I'm in at Rs 12,000. Will share the draft reel by the 15th."],
  ["INV-DEMO-002", "Thanks for reaching out. My rate for a reel + stories is usually 10,500. Could you do that?"],
  ["INV-DEMO-002", "Yes, confirmed at 10,500. Looking forward to it!"],
  ["INV-DEMO-003", "I'd need 22k for this, my engagement is really strong this quarter."],
  ["INV-DEMO-003", "Okay, 18,000 works for me. Deal."],
  ["INV-DEMO-004", "I'm getting 20k from another brand, so I need at least 18k."],
  ["INV-DEMO-004", "Can't go lower than 16k, sorry."],
  ["INV-DEMO-005", "Happy to do it. Would Glowleaf want category exclusivity for 60 days? That changes my rate."],
  ["INV-DEMO-006", "Sure! Just checking, do you plan to run my reel as a paid ad / whitelist it? Usage rights are extra."],
  ["INV-DEMO-007", "Please stop emailing me, I'm not taking brand deals right now."],
  ["INV-DEMO-008", "hmm maybe, let me see"],
  ["INV-DEMO-008", "not sure yet tbh"],
  ["INV-DEMO-009", "Thank you, but I'll pass on this one. My calendar is full this month."],
  ["INV-DEMO-010", "Could you do Rs 14,000? Sun care is a big part of my content."],
  // INV-DEMO-011 and INV-DEMO-012: no reply yet (the reminder goes at 40 min, NO_RESPONSE at 80).
];
