import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { now as clockNow, istDate } from "@/lib/clock";
import { costSnapshot } from "@/lib/services/cost";

export const GET = handle(async () => {
  await connection();
  const store = getStore();
  const now = await clockNow(store);
  const { month_calls, ...snap } = await costSnapshot(store, now);
  // Daily series for the current month (IST days) for sparklines.
  const byDay = new Map<string, { spend: number; calls: number }>();
  for (const c of month_calls) {
    const d = istDate(new Date(c.created_at));
    const cur = byDay.get(d) ?? { spend: 0, calls: 0 };
    byDay.set(d, { spend: cur.spend + c.cost_inr, calls: cur.calls + 1 });
  }
  const todayKey = istDate(now);
  const days: { date: string; spend_inr: number; calls: number }[] = [];
  for (let d = new Date(`${todayKey.slice(0, 8)}01T00:00:00Z`); d.toISOString().slice(0, 10) <= todayKey; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10);
    const v = byDay.get(k) ?? { spend: 0, calls: 0 };
    days.push({ date: k, spend_inr: Math.round(v.spend * 10000) / 10000, calls: v.calls });
  }
  const recent = month_calls.slice(-20).reverse();
  return json({ ...snap, days, recent_calls: recent });
});
