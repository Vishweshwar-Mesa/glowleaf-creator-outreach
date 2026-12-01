import * as XLSX from "xlsx";
import { writeFileSync } from "node:fs";
const creators = [
  ["C201", "Aisha Kapoor", "Skincare routines", 10000, 14000],
  ["C202", "Dev Malhotra", "Men's grooming", 12000, 15000],
  ["C203", "Nisha Rao", "Budget beauty", 9000, 11000],
  ["C204", "Rahul Sen", "Lifestyle", 11000, 13000],
  ["C205", "Kavya Iyer", "Clean beauty", 8000, 10000],
  ["C206", "Arnav Joshi", "Fitness & skin", 10000, 12000],
  ["C207", "Meghna Das", "Monsoon skin care", 9500, 12000],
].map(([creator_id, name, niche, standard_fee, max_fee]) => ({ creator_id, name, email: name.toLowerCase().replace(/[^a-z]+/g, ".") + "@example.com", niche, standard_fee, max_fee }));
const inv = creators.map((c, i) => ({ invite_id: `INV-${201 + i}`, creator_id: c.creator_id, campaign: "Hydra Gel Moisturiser launch", deliverables: "1 Instagram Reel + 2 Stories with link sticker", post_deadline: "2026-12-24", manager_email: "brand.manager@example.com" }));
const book = (C, I) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(C), "Creators"); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(I), "Invitations"); return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }); };
writeFileSync("glowleaf-roster.xlsx", book(creators, inv));
const broken = inv.map((r) => ({ ...r }));
broken[2].creator_id = "C299";        // creator not on the list
broken[5].manager_email = "";         // no manager email
writeFileSync("glowleaf-roster-incomplete.xlsx", book(creators, broken));
console.log("rosters written");
