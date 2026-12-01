import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const sc = JSON.parse(readFileSync("scenes.json", "utf8"));
const chunks = (t) => t.replace(/ I D/g, " ID").replace(/A I/g, "AI").match(/[^.!?]+[.!?]?/g).map((s) => s.trim()).filter(Boolean)
  .reduce((a, s) => { const l = a.at(-1); if (l && (l + " " + s).length < 90) a[a.length - 1] = l + " " + s; else a.push(s); return a; }, []);
mkdirSync("caps", { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 120 } });
const list = []; let t = 0; let n = 0;
for (const s of sc) {
  const target = s.dur + 0.4; const parts = chunks(s.text); const tot = parts.reduce((a, x) => a + x.length, 0); let acc = 0;
  for (const part of parts) {
    const a = t + (acc / tot) * s.dur; acc += part.length; const e = t + (acc / tot) * s.dur + (acc === tot ? 0.4 : 0);
    await p.setContent(`<html><body style="margin:0;background:transparent"><div id=c style="width:1280px;height:120px;display:flex;align-items:center;justify-content:center;background:#0d1310;color:#fff;font:600 30px/1.3 -apple-system,system-ui,sans-serif;text-align:center;padding:0 60px;box-sizing:border-box">${part}</div></body></html>`);
    const f = `caps/c${String(n++).padStart(2, "0")}.png`; await p.locator("#c").screenshot({ path: f });
    list.push({ f, a: +a.toFixed(2), e: +e.toFixed(2), text: part });
  }
  t += target;
}
await b.close(); writeFileSync("caps.json", JSON.stringify(list, null, 1)); console.log(list.length, "captions, total", t.toFixed(1), "s");
