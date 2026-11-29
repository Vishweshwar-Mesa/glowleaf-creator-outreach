import { inr } from "@/lib/utils";

/** Meter against the kill threshold, with a marker at the alert threshold. The fill carries severity. */
export function BurnMeter({ spent, alert, kill }: { spent: number; alert: number; kill: number }) {
  const pct = kill > 0 ? Math.min(1, spent / kill) : 1;
  const alertPct = kill > 0 ? Math.min(1, alert / kill) : 0;
  const state = spent >= kill ? "kill" : spent >= alert ? "alert" : "ok";
  const fill = state === "kill" ? "var(--status-critical)" : state === "alert" ? "var(--status-warning)" : "var(--chart-accent)";
  const label = state === "kill" ? "Kill switch on: AI calls stopped" : state === "alert" ? "Above alert threshold" : "Within budget";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-sm tabular-nums text-muted-foreground">{inr(spent, 2)} of {inr(kill)} kill</p>
      </div>
      <div
        className="relative mt-3 h-3 w-full rounded-full"
        style={{ background: "var(--chart-track)" }}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={kill}
        aria-valuenow={spent}
        aria-valuetext={`${inr(spent, 2)} spent today; alert at ${inr(alert)}, kill at ${inr(kill)}. ${label}.`}
      >
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(pct * 100, spent > 0 ? 1 : 0)}%`, background: fill }} />
        <div className="absolute -inset-y-1 w-0.5 rounded bg-foreground" style={{ left: `${alertPct * 100}%` }} aria-hidden />
      </div>
      <div className="relative mt-1.5 h-4 text-xs text-muted-foreground">
        <span className="absolute left-0">₹0</span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${Math.max(alertPct * 100, 8)}%` }}>alert {inr(alert)}</span>
        <span className="absolute right-0">kill {inr(kill)}</span>
      </div>
    </div>
  );
}
