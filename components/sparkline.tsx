"use client";
import { useId, useState } from "react";

export interface Point { label: string; value: number }

/** Single-series sparkline: de-emphasised line, accent on the current point, hover crosshair + tooltip. */
export function Sparkline({ points, format, ariaLabel, height = 40 }: { points: Point[]; format: (n: number) => string; ariaLabel: string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const W = 200;
  const H = height;
  const pad = 5;
  if (points.length === 0) return <div style={{ height }} />;
  const max = Math.max(...points.map((p) => p.value), 0) || 1;
  const x = (i: number) => (points.length === 1 ? W / 2 : pad + (i * (W - 2 * pad)) / (points.length - 1));
  const y = (v: number) => H - pad - (v / max) * (H - 2 * pad);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const last = points.length - 1;
  const h = hover ?? null;

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const rel = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - rel) < Math.abs(x(best) - rel)) best = i;
    setHover(best);
  }

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block w-full touch-none"
        style={{ height: H }}
        role="img"
        aria-label={`${ariaLabel}: ${points.length} points, latest ${format(points[last].value)}`}
        aria-describedby={id}
        onPointerMove={move}
        onPointerLeave={() => setHover(null)}
      >
        <line x1={0} x2={W} y1={H - pad} y2={H - pad} stroke="var(--chart-grid)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke="var(--chart-muted)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {h !== null && <line x1={x(h)} x2={x(h)} y1={0} y2={H} stroke="var(--muted-foreground)" strokeWidth={1} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />}
      </svg>
      {/* markers drawn in HTML so they stay round under preserveAspectRatio="none" */}
      <span className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${(x(last) / W) * 100}%`, top: y(points[last].value), background: "var(--chart-accent)", boxShadow: "0 0 0 2px var(--card)" }} />
      {h !== null && (
        <>
          <span className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${(x(h) / W) * 100}%`, top: y(points[h].value), background: "var(--foreground)", boxShadow: "0 0 0 2px var(--card)" }} />
          <div role="tooltip" className="pointer-events-none absolute -top-9 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-card px-2 py-1 text-xs shadow-sm" style={{ left: `${Math.min(85, Math.max(15, (x(h) / W) * 100))}%` }}>
            <span className="text-muted-foreground">{points[h].label}</span> <span className="font-medium tabular-nums">{format(points[h].value)}</span>
          </div>
        </>
      )}
      <span id={id} className="sr-only">Hover or see the daily table below for every value.</span>
    </div>
  );
}
