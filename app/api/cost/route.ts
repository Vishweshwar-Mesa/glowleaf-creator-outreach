import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { now as clockNow, istDate } from "@/lib/clock";
import { costSnapshot } from "@/lib/services/cost";

const WINDOW_DAYS = 30;

export const GET = handle(async () => {
  await connection();
  const store = getStore();
  const now = await clockNow(store);
  const { month_calls: _month, ...snap } = await costSnapshot(store, now);
  void _month;
  // Rolling 30 IST days for the trend lines (a calendar month is empty on the 1st).
  const todayKey = istDate(now);
  const start = new Date(`${todayKey}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (WINDOW_DAYS - 1));
  const calls = await store.listAiCalls(new Date(start.getTime() - 330 * 60000).toISOString());
  const byDay = new Map<string, { spend: number; calls: number }>();
  for (const c of calls) {
    const d = istDate(new Date(c.created_at));
    const cur = byDay.get(d) ?? { spend: 0, calls: 0 };
    byDay.set(d, { spend: cur.spend + c.cost_inr, calls: cur.calls + 1 });
  }
  const days: { date: string; spend_inr: number; calls: number }[] = [];
  for (let d = new Date(start); d.toISOString().slice(0, 10) <= todayKey; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10);
    const v = byDay.get(k) ?? { spend: 0, calls: 0 };
    days.push({ date: k, spend_inr: Math.round(v.spend * 10000) / 10000, calls: v.calls });
  }
  const spend30 = Math.round(days.reduce((a, d) => a + d.spend_inr, 0) * 100) / 100;
  return json({
    ...snap,
    days,
    spend_30d_inr: spend30,
    calls_30d: calls.length,
    sample_history: calls.some((c) => c.is_sample),
    recent_calls: calls.slice(-20).reverse(),
  });
});
