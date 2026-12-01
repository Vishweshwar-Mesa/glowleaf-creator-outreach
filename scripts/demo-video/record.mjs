// Records the Glowleaf demo: drives the real app (local production build) in sync with the narration,
// draws a visible cursor and burned-in captions, and writes timeline.json for the audio mix.
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3300";
const LIVE = "https://glowleaf-outreach-live.vercel.app";
const TICK = process.env.TICK ?? "local";
const scenes = JSON.parse(readFileSync(process.env.SCENES ?? "scenes.json", "utf8"));
const W = 1440, H = 900;

const OVERLAY = `
(() => {
  const mk = () => {
    if (document.getElementById("__cur")) return;
    const c = document.createElement("div"); c.id = "__cur";
    c.style.cssText = "position:fixed;left:0;top:0;width:22px;height:22px;margin:-3px 0 0 -3px;z-index:2147483647;pointer-events:none;transition:transform .08s;";
    c.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l7 19 2.6-7.4L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const cap = document.createElement("div"); cap.id = "__cap";
    cap.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);max-width:1100px;z-index:2147483646;pointer-events:none;background:rgba(12,18,14,.86);color:#fff;font:500 21px/1.35 system-ui,-apple-system,sans-serif;padding:10px 18px;border-radius:12px;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.25);opacity:0;transition:opacity .25s";
    cap.textContent = window.__capText || ""; if (cap.textContent) cap.style.opacity = 1;
    document.documentElement.append(c, cap);
    const p = window.__curPos || [W / 2, H / 2]; c.style.left = p[0] + "px"; c.style.top = p[1] + "px";
  };
  const W = ${W}, H = ${H};
  addEventListener("mousemove", (e) => { const c = document.getElementById("__cur"); if (!c) return; window.__curPos = [e.clientX, e.clientY]; c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
  addEventListener("mousedown", () => { const c = document.getElementById("__cur"); if (c) c.style.transform = "scale(.8)"; }, true);
  addEventListener("mouseup", () => { const c = document.getElementById("__cur"); if (c) c.style.transform = ""; }, true);
  window.__setCap = (t) => { window.__capText = t; mk(); const cap = document.getElementById("__cap"); cap.textContent = t; cap.style.opacity = t ? 1 : 0; };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mk); else mk();
})();`;

const slide = (title, lines, kicker = "") => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:radial-gradient(60rem 30rem at 85% -10%,rgba(227,154,47,.25),transparent 60%),radial-gradient(50rem 28rem at -10% 10%,rgba(47,107,79,.22),transparent 60%),#f6f1e7;font-family:Georgia,'Times New Roman',serif;color:#1c2a22">
<div style="max-width:1000px;padding:40px"><div style="font:600 14px system-ui;letter-spacing:.18em;text-transform:uppercase;color:#5f6b62">${kicker}</div>
<h1 style="font-size:64px;line-height:1.05;margin:.3em 0">${title}</h1>
<ul style="font:400 24px/1.6 system-ui;color:#33463b;padding-left:1.1em">${lines.map((l) => `<li>${l}</li>`).join("")}</ul></div></body></html>`)}`;

const chunks = (text) => text.replace(/ I D/g, " ID").replace(/A I/g, "AI").match(/[^.!?:]+[.!?:]?/g).map((s) => s.trim()).filter(Boolean)
  .reduce((acc, s) => { const last = acc.at(-1); if (last && (last + " " + s).length < 95) acc[acc.length - 1] = last + " " + s; else acc.push(s); return acc; }, []);

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: "raw", size: { width: W, height: H } }, colorScheme: "light", deviceScaleFactor: 1 });
await ctx.addInitScript(OVERLAY);
const page = await ctx.newPage();
page.setDefaultTimeout(5000);
const recStart = Date.now();
let caption = "";
const setCap = async (t) => { caption = t; await page.evaluate((x) => window.__setCap?.(x), t).catch(() => {}); };
const go = async (url) => { await page.goto(url, { waitUntil: url.startsWith("data:") ? "load" : "networkidle" }).catch(() => {}); await page.evaluate((x) => window.__setCap?.(x), caption).catch(() => {}); };
const wait = (ms) => page.waitForTimeout(ms);
const moveTo = async (loc, opts = {}) => { const b = await loc.boundingBox(); if (!b) return; await page.mouse.move(b.x + b.width * (opts.fx ?? 0.5), b.y + b.height * (opts.fy ?? 0.5), { steps: 22 }); };
const click = async (loc) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); await moveTo(loc); await wait(180); await loc.click(); };
const api = (path, init) => fetch(BASE + path, init).then((r) => r.json());
const tick = (m) => api("/api/tick", { method: "POST", headers: { authorization: `Bearer ${TICK}`, "content-type": "application/json" }, body: JSON.stringify({ advance_minutes: m }) });
const card = (name) => page.locator("[data-flip-id]", { hasText: name }).first();
async function reply(name, texts) {
  await click(card(name));
  await wait(900);
  for (const t of texts) {
    const box = page.locator("#sim");
    await box.waitFor({ timeout: 8000 }).catch(() => {});
    if (!(await box.count())) break;
    await click(box);
    await box.fill(t);
    await click(page.getByRole("button", { name: "Send reply" }));
    await wait(1700);
  }
}
const closeSheet = async () => { await page.keyboard.press("Escape"); await wait(1200); };

const actions = {
  title: async () => { await go(slide("Glowleaf Creator Outreach", ["9 days to lock a campaign today", "1 deal in 4 closes above the approved rate", "Goal: deals closed in a day, never above the approved fee"], "Mesa mid-term build")); },
  overview: async () => { await go(BASE + "/"); await wait(1200); const c = page.locator("[data-card]").first(); await moveTo(c, { fx: 0.3, fy: 0.3 }); await page.mouse.move(700, 520, { steps: 30 }); await wait(800); await moveTo(page.locator("[data-card]").nth(1), { fx: 0.7, fy: 0.6 }); await wait(1500); await page.mouse.wheel(0, 500); await wait(1500); await page.mouse.wheel(0, -500); },
  creators: async () => { await go(BASE + "/creators"); await wait(1500); const s = page.getByPlaceholder("Search name, email, handle, city, tag"); await click(s); await s.pressSequentially("Mumbai", { delay: 90 }); await wait(2200); await s.fill(""); await wait(600); await page.mouse.wheel(0, 300); await wait(1500); await page.mouse.wheel(0, -300); },
  broken: async () => { await go(BASE + "/campaigns"); await wait(500); await click(page.getByRole("button", { name: "Upload roster" })); await wait(900); await page.setInputFiles("#roster-file", "glowleaf-roster-incomplete.xlsx"); await wait(1800); await moveTo(page.getByText("Rejected: nothing was sent to creators.")); },
  upload: async () => { await page.setInputFiles("#roster-file", "glowleaf-roster.xlsx"); await wait(2200);
    const camp = (await api("/api/campaigns")).campaigns.find((c) => c.name.startsWith("Hydra")); await go(`${BASE}/campaigns/${camp.id}`); await wait(800); await page.mouse.wheel(0, 380); },
  pipeline: async () => { await wait(800); for (const n of ["Aisha Kapoor", "Dev Malhotra", "Meghna Das"]) { await moveTo(card(n)); await wait(900); } await page.locator("text=Latest emails in this campaign").scrollIntoViewIfNeeded(); await wait(2500); await page.mouse.wheel(0, -2000); await wait(500); await page.mouse.wheel(0, 380); },
  accept: async () => { await reply("Aisha Kapoor", ["Yes, happy to do it!"]); await closeSheet(); },
  propose: async () => { await reply("Dev Malhotra", ["Can you do 14,000?", "Yes, confirmed."]); await closeSheet(); },
  counter: async () => { await reply("Nisha Rao", ["I need 25,000. My audience is huge and another brand offered more.", "Still need at least 20,000."]); await closeSheet(); },
  escalate: async () => { await reply("Rahul Sen", ["Would you need exclusivity with other skincare brands?"]); await wait(1200); await closeSheet(); },
  unclear: async () => { await reply("Kavya Iyer", ["hmm, maybe", "not sure yet"]); await closeSheet(); },
  optout: async () => { await reply("Arnav Joshi", ["Please stop emailing me."]); await closeSheet(); },
  noreply: async () => { await moveTo(card("Meghna Das")); await tick(41); await wait(5500); await tick(40); await wait(6000); },
  summaryOld: async () => { await page.evaluate(() => document.querySelector("[data-summary]")?.scrollIntoView({ behavior: "smooth", block: "start" })); await wait(900); await page.mouse.wheel(0, -70); await wait(600); await moveTo(page.locator("[data-summary] pre").first(), { fx: 0.35, fy: 0.2 }); await wait(4000); },
  cost: async () => { await go(BASE + "/cost"); await wait(2500); await page.mouse.wheel(0, 450); await wait(3000); await page.mouse.wheel(0, 400); },
  live: async () => { await go(LIVE + "/settings"); await wait(2000); await moveTo(page.getByText(/Connected as/).first()); await wait(2500); await moveTo(page.getByRole("button", { name: /Send me a test email/ })); },
  summary: async () => { await tick(41); await wait(1500); await tick(40); await wait(1000); await page.reload({ waitUntil: "networkidle" }); await page.evaluate((x) => window.__setCap?.(x), caption); await page.evaluate(() => document.querySelector("[data-summary]")?.scrollIntoView({ behavior: "smooth", block: "start" })); await wait(900); await page.mouse.wheel(0, -70); await moveTo(page.locator("[data-summary] pre").first(), { fx: 0.35, fy: 0.2 }); },
  close: async () => { await go(slide("Every rule in the brief, in code", ["58 automated tests pass", "The AI only reads replies; code decides every fee", "Live copy sends real email through Gmail", "glowleaf-creator-outreach-ten.vercel.app"], "Glowleaf Creator Outreach")); },
};

const timeline = [];
for (const s of scenes) {
  const t0 = Date.now();
  timeline.push({ id: s.id, start: (t0 - recStart) / 1000, dur: s.dur });
  const parts = chunks(s.text);
  const totalChars = parts.reduce((a, p) => a + p.length, 0);
  let acc = 0;
  const timers = parts.map((p) => { const at = (acc / totalChars) * s.dur * 1000; acc += p.length; return setTimeout(() => setCap(p), at); });
  await setCap(parts[0]);
  const act = (actions[s.id] ?? (async () => {}))().catch((e) => console.error(s.id, e.message));
  await Promise.all([act, new Promise((r) => setTimeout(r, s.dur * 1000 + 700))]);
  timers.forEach(clearTimeout);
  console.log(`${s.id} ${((Date.now() - t0) / 1000).toFixed(1)}s (audio ${s.dur}s)`);
}
await setCap("");
await wait(800);
const total = (Date.now() - recStart) / 1000;
await page.close();
const videoPath = await page.video().path();
await ctx.close();
await browser.close();
writeFileSync("timeline.json", JSON.stringify({ video: videoPath, total, scenes: timeline }, null, 1));
console.log("video:", videoPath, "total", total.toFixed(1), "s");
