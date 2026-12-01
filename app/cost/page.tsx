"use client";
import { BurnMeter } from "@/components/burn-meter";
import { SampleBadge } from "@/components/campaign-card";
import { Sparkline } from "@/components/sparkline";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePoll } from "@/components/use-poll";
import { inr } from "@/lib/utils";

interface Cost {
  model: string;
  labeler: string;
  spend_today_inr: number;
  spend_month_inr: number;
  calls_today: number;
  calls_month: number;
  tokens_today: { input: number; output: number };
  alert_inr: number;
  kill_inr: number;
  alert: boolean;
  killed: boolean;
  days: { date: string; spend_inr: number; calls: number }[];
  spend_30d_inr: number;
  calls_30d: number;
  sample_history: boolean;
  recent_calls: { id: string; model: string; input_tokens: number; output_tokens: number; cost_inr: number; ok: boolean; created_at: string; is_sample?: boolean }[];
}

const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function Tile({ label, value, sub, children }: { label: string; value: string; sub: string; children?: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-display text-3xl font-semibold tracking-tight">{value}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
        {children}
      </CardContent>
    </Card>
  );
}

interface Feedback {
  corrections_30d: number;
  examples_stored: number;
  replies_with_examples_today: number;
  fallback_labels_today: number;
  correction_rate: number;
  halt_above: number;
}

/** Mihir's six-step loop, one number per step, so a failing loop can be debugged in order. */
function FeedbackLoop({ f }: { f: Feedback | undefined }) {
  const steps = [
    { k: "Act", v: "Decision + email", d: "Rules engine acts on each reply" },
    { k: "Signal", v: String(f?.corrections_30d ?? 0), d: "Manager corrections, last 30 days" },
    { k: "Capture + Store", v: String(f?.examples_stored ?? 0), d: "Corrected replies kept with the right intent" },
    { k: "Retrieve", v: "Keyword", d: "Top 3 most similar corrected replies" },
    { k: "Apply", v: String(f?.replies_with_examples_today ?? 0), d: "Replies labelled with examples today" },
  ];
  const rate = f?.correction_rate ?? 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Feedback loop</CardTitle>
        <CardDescription>
          When the manager corrects a decision, that reply becomes an example for the labeler (never with fees). Correction rate{" "}
          <span className="font-mono">{(rate * 100).toFixed(0)}%</span>; automation halts above {((f?.halt_above ?? 0.2) * 100).toFixed(0)}%. Offline labels today:{" "}
          <span className="font-mono">{f?.fallback_labels_today ?? 0}</span>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-3 sm:grid-cols-5">
          {steps.map((s, i) => (
            <li key={s.k} className="rounded-xl border border-border bg-background/60 p-3">
              <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{i + 1}. {s.k}</div>
              <div className="mt-1 font-display text-xl font-semibold">{s.v}</div>
              <div className="text-xs text-muted-foreground">{s.d}</div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

export default function CostPage() {
  const { data, error } = usePoll<Cost>("/api/cost", 15000);
  const { data: status } = usePoll<{ feedback: Feedback }>("/api/status", 15000);
  const days = data?.days ?? [];
  const cumulative = days.map((d, i) => ({ label: short(d.date), value: days.slice(0, i + 1).reduce((a, x) => a + x.spend_inr, 0) }));
  const daily = days.map((d) => ({ label: short(d.date), value: d.spend_inr }));
  const calls = days.map((d) => ({ label: short(d.date), value: d.calls }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-3xl font-semibold">AI cost and quality {data?.sample_history && <SampleBadge />}</h1>
        <p className="text-sm text-muted-foreground">
          Every Gemini call is logged with model, tokens and cost. Days run on IST.{" "}
          {data && <>Model <span className="font-mono">{data.model}</span>; active labeler <span className="font-mono">{data.labeler}</span>.</>}
          {data?.sample_history && <> Earlier days include sample history so the trends have data; today&apos;s numbers (alert and kill switch) are always real.</>}
        </p>
      </div>
      {error && <p className="text-sm" role="alert">{error}</p>}
      <FeedbackLoop f={status?.feedback} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Spend today" value={inr(data?.spend_today_inr ?? 0, 2)} sub={`alert at ${inr(data?.alert_inr ?? 1000)}`}>
          <Sparkline points={daily} format={(n) => inr(n, 2)} ariaLabel="Daily spend, last 30 days" />
        </Tile>
        <Tile label="Spend, last 30 days" value={inr(data?.spend_30d_inr ?? 0, 2)} sub={`cumulative · ${inr(data?.spend_month_inr ?? 0, 2)} this month`}>
          <Sparkline points={cumulative} format={(n) => inr(n, 2)} ariaLabel="Cumulative spend, last 30 days" />
        </Tile>
        <Tile label="AI calls today" value={(data?.calls_today ?? 0).toLocaleString("en-IN")} sub={`${(data?.calls_30d ?? 0).toLocaleString("en-IN")} in the last 30 days`}>
          <Sparkline points={calls} format={(n) => `${n} calls`} ariaLabel="AI calls per day, last 30 days" />
        </Tile>
        <Tile
          label="Tokens today"
          value={((data?.tokens_today.input ?? 0) + (data?.tokens_today.output ?? 0)).toLocaleString("en-IN")}
          sub={`${(data?.tokens_today.input ?? 0).toLocaleString("en-IN")} in · ${(data?.tokens_today.output ?? 0).toLocaleString("en-IN")} out`}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Burn meter (today)</CardTitle>
          <CardDescription>
            At {inr(data?.alert_inr ?? 1000)} the manager gets an alert. At {inr(data?.kill_inr ?? 10000)} AI calls stop for the day, the manager is told, and replies are escalated instead.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BurnMeter spent={data?.spend_today_inr ?? 0} alert={data?.alert_inr ?? 1000} kill={data?.kill_inr ?? 10000} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader><CardTitle>Daily spend</CardTitle><CardDescription>Last 30 days; table view of the sparklines.</CardDescription></CardHeader>
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-5 py-2 font-medium">Date</th><th className="px-3 py-2 text-right font-medium">Calls</th><th className="px-5 py-2 text-right font-medium">Spend</th></tr></thead>
              <tbody className="tabular-nums">
                {[...days].reverse().map((d) => (
                  <tr key={d.date} className="border-b border-border last:border-0"><td className="px-5 py-2">{short(d.date)}</td><td className="px-3 py-2 text-right">{d.calls}</td><td className="px-5 py-2 text-right">{inr(d.spend_inr, 4)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader><CardTitle>Recent calls</CardTitle><CardDescription>Last 20 AI calls, last 30 days.</CardDescription></CardHeader>
          <div className="max-h-80 overflow-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-5 py-2 font-medium">Time</th><th className="px-3 py-2 text-right font-medium">In</th><th className="px-3 py-2 text-right font-medium">Out</th><th className="px-5 py-2 text-right font-medium">Cost</th></tr></thead>
              <tbody className="tabular-nums">
                {(data?.recent_calls ?? []).length === 0 && <tr><td colSpan={4} className="px-5 py-6 text-center text-muted-foreground">No AI calls yet.</td></tr>}
                {(data?.recent_calls ?? []).map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-2">{new Date(c.created_at).toLocaleString("en-IN", { timeStyle: "short", dateStyle: "short" })}{!c.ok && <span className="ml-1 text-xs text-muted-foreground">(failed)</span>}{c.is_sample && <span className="ml-1.5"><SampleBadge /></span>}</td>
                    <td className="px-3 py-2 text-right">{c.input_tokens}</td><td className="px-3 py-2 text-right">{c.output_tokens}</td><td className="px-5 py-2 text-right">{inr(c.cost_inr, 4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
