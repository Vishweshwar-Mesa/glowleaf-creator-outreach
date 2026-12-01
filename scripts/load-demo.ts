/**
 * Load the DEMO roster into a running app and play the demo creator replies.
 *   BASE_URL=https://<app> npx tsx scripts/load-demo.ts            (default http://localhost:3000)
 *   npx tsx scripts/load-demo.ts --xlsx                             (only write public/demo-roster.xlsx)
 * Replies are spaced out (DEMO_REPLY_PAUSE_MS, default 8000) so a free-tier model key is not rate-limited.
 */
import * as XLSX from "xlsx";
import { writeFileSync } from "node:fs";
import { DEMO_REPLIES, demoRoster } from "./demo-data";

const base = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const pause = Number(process.env.DEMO_REPLY_PAUSE_MS ?? 8000);

function workbook() {
  const r = demoRoster();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.Creators), "Creators");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.Invitations), "Invitations");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

async function main() {
  const buf = workbook();
  writeFileSync("public/demo-roster.xlsx", buf);
  console.log("wrote public/demo-roster.xlsx");
  if (process.argv.includes("--xlsx")) return;

  const fd = new FormData();
  fd.append("file", new Blob([new Uint8Array(buf)]), "glowleaf-demo-roster.xlsx");
  const up = await fetch(`${base}/api/upload`, { method: "POST", body: fd });
  console.log("upload", up.status, JSON.stringify(await up.json()).slice(0, 200));
  if (up.status !== 201) process.exit(1);

  for (const [invite_id, body] of DEMO_REPLIES) {
    await new Promise((r) => setTimeout(r, pause));
    const res = await fetch(`${base}/api/replies`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite_id, body }) });
    const j = await res.json();
    console.log(invite_id, "→", j.status, j.decision, j.labeler ?? "");
  }
}

main();
