"use client";
import { useRef } from "react";
import { gsap, reducedMotion, useGSAP } from "./motion";

/**
 * "Campaign locked" ring: share of invitations that have reached a final status.
 * Segments are the outcome mix (confirmed / escalated / declined / no response), drawn in order.
 */
export function LockRing({ parts, total, size = 148 }: { parts: { key: string; value: number; color: string; label: string }[]; total: number; size?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const r = (size - 16) / 2;
  const c = 2 * Math.PI * r;
  const done = parts.reduce((a, p) => a + p.value, 0);
  const lens = parts.map((p) => (total ? (p.value / total) * c : 0));
  const segs = parts.map((p, i) => ({ ...p, len: lens[i], offset: lens.slice(0, i).reduce((a, b) => a + b, 0) }));

  useGSAP(
    () => {
      const arcs = ref.current?.querySelectorAll<SVGCircleElement>("[data-arc]");
      if (!arcs?.length || reducedMotion()) return;
      gsap.from(arcs, { strokeDasharray: `0 ${c}`, duration: 1.2, ease: "power3.out", stagger: 0.12 });
    },
    { scope: ref, dependencies: [done, total] },
  );

  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg ref={ref} width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={`${done} of ${total} invitations resolved`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={12} />
        {segs.map((s) =>
          s.len > 0 ? (
            <circle
              key={s.key}
              data-arc
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={12}
              strokeLinecap="butt"
              strokeDasharray={`${Math.max(s.len - 2, 0.5)} ${c}`}
              strokeDashoffset={-s.offset}
            >
              <title>{`${s.label}: ${s.value}`}</title>
            </circle>
          ) : null,
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display text-3xl font-semibold leading-none tabular-nums">{pct}%</div>
          <div className="mt-1 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">resolved</div>
        </div>
      </div>
    </div>
  );
}
