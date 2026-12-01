/** Writes public/roster-template.xlsx: the Mesa roster format (Creators + Invitations sheets) with two example rows. */
import * as XLSX from "xlsx";
import { writeFileSync } from "node:fs";

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(
  wb,
  XLSX.utils.json_to_sheet([
    { creator_id: "C001", name: "Creator name", email: "creator.one@example.com", niche: "Skincare routines", standard_fee: 12000, max_fee: 15000 },
    { creator_id: "C002", name: "Second creator", email: "creator.two@example.com", niche: "Men's grooming", standard_fee: 9000, max_fee: 11000 },
  ]),
  "Creators",
);
XLSX.utils.book_append_sheet(
  wb,
  XLSX.utils.json_to_sheet([
    { invite_id: "INV-101", creator_id: "C001", campaign: "Your campaign name", deliverables: "1 Instagram Reel + 2 Stories", post_deadline: "2026-12-31", manager_email: "manager@example.com" },
    { invite_id: "INV-102", creator_id: "C002", campaign: "Your campaign name", deliverables: "1 Instagram Reel + 2 Stories", post_deadline: "2026-12-31", manager_email: "manager@example.com" },
  ]),
  "Invitations",
);
writeFileSync("public/roster-template.xlsx", XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);
console.log("wrote public/roster-template.xlsx");
