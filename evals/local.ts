/* Build + start the app on :3100 in sandbox mode with the memory store and heuristic labeler, run evals, stop.
 * `--no-build` reuses an existing .next build. */
import { spawn, spawnSync } from "node:child_process";
import { runEvals } from "./run";

const PORT = 3100;
const SECRET = "local-evals-secret";
const env = {
  ...process.env,
  EMAIL_MODE: "sandbox",
  TICK_SECRET: SECRET,
  SUPABASE_URL: "",
  SUPABASE_SERVICE_ROLE_KEY: "",
  GEMINI_API_KEY: "",
  OPENROUTER_API_KEY: "",
  AI_GATEWAY_API_KEY: "",
  VERCEL_OIDC_TOKEN: "",
  VERCEL: "",
  RESEND_API_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
};

async function main() {
  if (!process.argv.includes("--no-build")) {
    const b = spawnSync("npx", ["next", "build"], { stdio: "inherit", env });
    if (b.status !== 0) process.exit(b.status ?? 1);
  }
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "inherit", "inherit"], detached: true });
  const stop = () => {
    try {
      process.kill(-server.pid!, "SIGTERM");
    } catch {}
  };
  process.on("exit", stop);
  const base = `http://localhost:${PORT}`;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${base}/api/status`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const s = await runEvals(base, SECRET);
  stop();
  process.exit(s.failed_critical + s.failed_high > 0 ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
