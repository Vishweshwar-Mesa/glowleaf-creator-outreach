"use client";
import { useRef } from "react";
import Link from "next/link";
import { CountUp } from "./count-up";
import { gsap, reducedMotion, useGSAP } from "./motion";
import { ArrowUpRight, CalendarDays, Users } from "lucide-react";
import { inr } from "@/lib/utils";

export interface CampaignStats {
  total: number; open: number; invited: number; negotiating: number; confirmed: number; declined: number; no_response: number; escalated: number;
  resolved_pct: number; committed_inr: number; under_max_inr: number; started_at: string | null; last_activity_at: string | null;
}
export interface CampaignSummary {
  id: string; name: string; product: string; deliverables: string; post_deadline: string; manager_email: string; budget_inr: number | null; is_sample: boolean; created_at: string;
  stats: CampaignStats; phase: string;
}

export const SEGMENTS = [
  { k: "confirmed", label: "Confirmed", color: "var(--status-good)" },
  { k: "negotiating", label: "Negotiating", color: "var(--accent)" },
  { k: "invited", label: "Invited", color: "var(--status-open)" },
  { k: "escalated", label: "Needs you", color: "var(--status-warning)" },
  { k: "declined", label: "Declined", color: "var(--status-critical)" },
  { k: "no_response", label: "No response", color: "var(--status-neutral)" },
] as const;

/** One bar, every creator in the campaign, coloured by where their deal stands. */
export function StatusBar({ s, height = 8 }: { s: CampaignStats; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const sig = SEGMENTS.map((g) => s[g.k]).join(",");
  // Segments grow in left to right, and again whenever the mix changes.
  useGSAP(
    () => {
      if (reducedMotion() || !ref.current) return;
      gsap.from(ref.current.children, { scaleX: 0, transformOrigin: "left center", duration: 0.6, ease: "power3.out", stagger: 0.06 });
    },
    { scope: ref, dependencies: [sig] },
  );
  return (
    <div ref={ref} className="flex w-full overflow-hidden rounded-full bg-muted" style={{ height }} role="img" aria-label={SEGMENTS.map((g) => `${g.label} ${s[g.k]}`).join(", ")}>
      {s.total > 0 && SEGMENTS.map((g) => (s[g.k] ? <div key={g.k} style={{ width: `${(s[g.k] / s.total) * 100}%`, background: g.color }} title={`${g.label}: ${s[g.k]}`} /> : null))}
    </div>
  );
}

export const PHASE_TONE: Record<string, string> = {
  "Collecting replies": "var(--status-open)",
  "Needs your decision": "var(--status-warning)",
  Locked: "var(--status-good)",
  "Not started": "var(--status-neutral)",
};

export function PhaseBadge({ phase }: { phase: string }) {
  const c = PHASE_TONE[phase] ?? "var(--status-neutral)";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium" style={{ borderColor: `color-mix(in oklab, ${c} 45%, var(--border))`, background: `color-mix(in oklab, ${c} 12%, transparent)` }}>
      <span className="size-1.5 rounded-full" style={{ background: c }} aria-hidden />
      {phase}
    </span>
  );
}

export function SampleBadge() {
  return <span className="rounded bg-accent-soft px-1.5 py-px font-mono text-[9px] font-semibold tracking-wider text-foreground" title="Sample data seeded to show the product; replace with your own">SAMPLE</span>;
}

export function CampaignCard({ c }: { c: CampaignSummary }) {
  const s = c.stats;
  const budgetPct = c.budget_inr ? Math.min(100, (s.committed_inr / c.budget_inr) * 100) : null;
  const card = useRef<HTMLAnchorElement>(null);
  // Interactive: the card tilts a little toward the pointer, and settles back when it leaves.
  const tilt = (e: React.MouseEvent) => {
    if (reducedMotion() || !card.current) return;
    const r = card.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    gsap.to(card.current, { rotateY: x * 6, rotateX: -y * 6, transformPerspective: 900, duration: 0.4, ease: "power2.out" });
  };
  const settle = () => card.current && gsap.to(card.current, { rotateX: 0, rotateY: 0, duration: 0.6, ease: "elastic.out(1, 0.5)" });
  return (
    <Link
      ref={card}
      onMouseMove={tilt}
      onMouseLeave={settle}
      href={`/campaigns/${c.id}`}
      data-card
      className="group flex flex-col gap-3 rounded-2xl border border-border bg-card/85 p-4 shadow-[0_20px_40px_-32px_rgb(30_60_45/0.35)] transition-[transform,box-shadow,border-color] hover:-translate-y-0.5 hover:border-[color-mix(in_oklab,var(--leaf)_35%,var(--border))]"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate font-display text-lg font-semibold leading-tight">{c.name}</h3>
            {c.is_sample && <SampleBadge />}
          </div>
          <p className="truncate text-xs text-muted-foreground">{c.product || c.deliverables}</p>
        </div>
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
      </div>
      <div className="flex items-center justify-between gap-2">
        <PhaseBadge phase={c.phase} />
        <span className="text-xs tabular-nums text-muted-foreground">{s.resolved_pct}% resolved</span>
      </div>
      <StatusBar s={s} />
      <dl className="grid grid-cols-3 gap-2 text-xs">
        <div><dt className="text-muted-foreground">Confirmed</dt><dd className="font-display text-lg font-semibold tabular-nums"><CountUp value={s.confirmed} /><span className="text-xs font-normal text-muted-foreground">/{s.total}</span></dd></div>
        <div><dt className="text-muted-foreground">Needs you</dt><dd className="font-display text-lg font-semibold tabular-nums"><CountUp value={s.escalated} /></dd></div>
        <div><dt className="text-muted-foreground">Committed</dt><dd className="font-display text-lg font-semibold tabular-nums"><CountUp value={s.committed_inr} format={(n) => inr(Math.round(n))} /></dd></div>
      </dl>
      {budgetPct !== null && (
        <div>
          <div className="flex justify-between text-[11px] text-muted-foreground"><span>Budget used</span><span className="tabular-nums">{inr(s.committed_inr)} / {inr(c.budget_inr)}</span></div>
          <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${budgetPct}%`, background: budgetPct > 90 ? "var(--status-warning)" : "var(--leaf)" }} /></div>
        </div>
      )}
      <div className="mt-auto flex items-center gap-3 border-t border-border/70 pt-2.5 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Users className="size-3" aria-hidden /> {s.total} creators</span>
        <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" aria-hidden /> post by {c.post_deadline}</span>
      </div>
    </Link>
  );
}
