/**
 * Maker-checker: ask Gemini (on the deployed server, with its key) to review this eval table against the brief.
 *   BASE_URL=https://<app> TICK_SECRET=... npm run evals:review     → writes evals/REVIEW.md
 */
import { writeFileSync } from "node:fs";
import { CASE_META, CASES } from "./cases";

const base = (process.env.BASE_URL || "http://localhost:3000").replace(
  /\/$/,
  "",
);
const cases = CASES.map((c) => ({
  id: c.id,
  rule: CASE_META[c.id]?.rule,
  type: CASE_META[c.id]?.type,
  input: c.input,
  expected: c.expected,
  assertion: c.assertion,
  severity: c.severity,
}));

async function main() {
  const res = await fetch(`${base}/api/evals/review`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.TICK_SECRET ?? ""}`,
    },
    body: JSON.stringify({ cases }),
  });
  const body = await res.json();
  if (!res.ok) {
    console.error(`review failed (${res.status}): ${body.error}`);
    process.exit(1);
  }
  const md = `# Eval review by ${body.model} (maker-checker)\n\nGenerated ${new Date().toISOString().slice(0, 10)} by \`npm run evals:review\`. The app and the evals were written by Claude; this review is by Gemini. Findings are triaged in evals/README.md.\n\n${body.markdown}\n`;
  writeFileSync("evals/REVIEW.md", md);
  console.log(`wrote evals/REVIEW.md (${md.length} chars, ${body.model})`);
}

main();
