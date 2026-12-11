/* Eval harness: runs every case against the sandbox API and writes evals/report.json.
 * Usage: BASE_URL=http://localhost:3100 TICK_SECRET=... tsx evals/run.ts [--markdown]
 * Exit code 1 if any critical or high case fails. */
import { writeFileSync } from "node:fs";
import { CASE_META, CASES, SANDBOX_ONLY, type Ctx } from "./cases";
import { makeApi } from "./client";

export async function runEvals(base: string, tickSecret: string) {
  const api = makeApi(base, tickSecret);
  const runId = Date.now().toString(36).toUpperCase();
  const live = (await api.status()).email_mode === "live";
  if (live) console.log("Live copy: clock can't be fast-forwarded; sandbox-only cases are skipped. Every address is @example.com, so no real email is sent.");
  const results = [];
  for (const c of CASES) {
    if (live && SANDBOX_ONLY[c.id]) {
      results.push({ id: c.id, name: c.name, rule: CASE_META[c.id]?.rule, type: CASE_META[c.id]?.type, severity: c.severity, input: c.input, expected: c.expected, assertion: c.assertion, pass: true, skipped: SANDBOX_ONLY[c.id], failures: [], checks: 0, ms: 0 });
      console.log(`SKIP  ${c.id} [${c.severity}] ${c.name} (${SANDBOX_ONLY[c.id]})`);
      continue;
    }
    const failures: string[] = [];
    const passes: string[] = [];
    const t: Ctx = {
      run: runId,
      live,
      inv: (n = 1) => `INV-${c.id}-${runId}-${n}`,
      email: (n = 1) => `creator.${c.id.toLowerCase()}.${runId.toLowerCase()}.${n}@example.com`,
      check: (cond, msg) => void (cond ? passes : failures).push(msg),
    };
    const started = Date.now();
    try {
      if (!live) await api.tick(1440); // new sandbox day: isolates daily caps between cases
      await c.run(api, t);
    } catch (e) {
      failures.push(`error: ${e instanceof Error ? e.message : String(e)}`);
    }
    const pass = failures.length === 0;
    results.push({ id: c.id, name: c.name, rule: CASE_META[c.id]?.rule, type: CASE_META[c.id]?.type, severity: c.severity, input: c.input, expected: c.expected, assertion: c.assertion, pass, failures, checks: passes.length + failures.length, ms: Date.now() - started });
    console.log(`${pass ? "PASS" : "FAIL"}  ${c.id} [${c.severity}] ${c.name}${pass ? "" : "\n      - " + failures.join("\n      - ")}`);
  }
  const status = await api.status();
  const summary = {
    base,
    labeler: status.labeler,
    storage: status.storage,
    commit: status.commit,
    total: results.length,
    passed: results.filter((r) => r.pass && !("skipped" in r && r.skipped)).length,
    skipped: results.filter((r) => "skipped" in r && r.skipped).length,
    failed_critical: results.filter((r) => !r.pass && r.severity === "critical").length,
    failed_high: results.filter((r) => !r.pass && r.severity === "high").length,
    failed_low: results.filter((r) => !r.pass && r.severity === "low").length,
  };
  writeFileSync("evals/report.json", JSON.stringify({ summary, results }, null, 2));
  console.log(`\n${summary.passed}/${summary.total - summary.skipped} passed${summary.skipped ? ` (${summary.skipped} sandbox-only skipped)` : ""} · critical fails ${summary.failed_critical} · high fails ${summary.failed_high} · labeler=${summary.labeler} storage=${summary.storage}`);
  return summary;
}

export function markdownTable() {
  const esc = (x: string) => x.replace(/\|/g, "\\|");
  const order = Object.keys(CASE_META);
  const sorted = [...CASES].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const rows = sorted.map((c) => `| ${c.id} | ${esc(CASE_META[c.id]?.rule ?? "")} | ${CASE_META[c.id]?.type ?? ""} | ${esc(c.input)} | ${esc(c.expected)} | ${esc(c.assertion)} | ${c.severity} |`);
  return ["| ID | Rule | Type | Input | Expected output | Assertion | Severity |", "|---|---|---|---|---|---|---|", ...rows].join("\n");
}

const isMain = process.argv[1]?.endsWith("run.ts");
if (isMain) {
  if (process.argv.includes("--markdown")) {
    console.log(markdownTable());
  } else {
    const base = process.env.BASE_URL ?? "http://localhost:3100";
    const secret = process.env.TICK_SECRET ?? "";
    runEvals(base, secret).then((s) => process.exit(s.failed_critical + s.failed_high > 0 ? 1 : 0), (e) => {
      console.error(e);
      process.exit(1);
    });
  }
}
