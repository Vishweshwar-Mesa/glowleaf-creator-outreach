"use client";
import { useCallback, useRef, useState } from "react";
import { AlertTriangle, Clock3, KanbanSquare, Rows3 } from "lucide-react";
import { ActivityFeed } from "@/components/activity-feed";
import { CountUp } from "@/components/count-up";
import { InvitationSheet } from "@/components/invitation-sheet";
import { InvitationsTable, type InvitationRow } from "@/components/invitations-table";
import { LockRing } from "@/components/lock-ring";
import { gsap, reducedMotion, useGSAP } from "@/components/motion";
import { isDemo, PipelineBoard } from "@/components/pipeline-board";
import { UploadCard } from "@/components/upload-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePoll } from "@/components/use-poll";
import { cn, inr } from "@/lib/utils";

interface Status {
  storage: string;
  email_mode: string;
  labeler: string;
  commit: string | null;
  now: string;
  halted: { rate: number } | null;
  today: { invitations: number; invitations_warn_above: number; invitations_max: number; emails: number; email_ceiling: number };
  cost: { today_inr: number; alert: boolean; killed: boolean };
  invitations: InvitationRow[];
}

const FINAL = new Set(["CONFIRMED", "DECLINED", "NO_RESPONSE", "ESCALATED"]);
const HARD_STOP_MIN = 105;

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-border bg-card/70 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{children}</span>;
}

function Stat({ label, value, sub, tone, format }: { label: string; value: number; sub?: string; tone: string; format?: (n: number) => string }) {
  return (
    <div data-stat className="rounded-2xl border border-border bg-card/80 p-4 backdrop-blur">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="size-1.5 rounded-full" style={{ background: tone }} aria-hidden />
        {label}
      </div>
      <div className="mt-1 font-display text-3xl font-semibold tabular-nums">
        <CountUp value={value} format={format} />
      </div>
      {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

/** The latest campaign = invitations created with the most recent upload. */
function latestCampaign(rows: InvitationRow[]) {
  if (!rows.length) return null;
  const newest = rows.reduce((a, r) => (r.created_at > a.created_at ? r : a));
  const t = Date.parse(newest.created_at);
  const group = rows.filter((r) => r.campaign === newest.campaign && Math.abs(Date.parse(r.created_at) - t) < 5 * 60_000);
  return { name: newest.campaign, startedAt: Math.min(...group.map((r) => Date.parse(r.created_at))), rows: group };
}

export default function Home() {
  const flip = useRef<(() => void) | null>(null);
  const { data, error, reload } = usePoll<Status>("/api/status", 10000, flip);
  const [open, setOpen] = useState<{ id: string; focus: "emails" | "escalation" } | null>(null);
  const [view, setView] = useState<"board" | "table">("board");
  const now = data ? Date.parse(data.now) : 0;
  const close = useCallback(() => setOpen(null), []);
  const hero = useRef<HTMLDivElement>(null);

  const rows = data?.invitations ?? [];
  const camp = latestCampaign(rows);
  const cr = camp?.rows ?? [];
  const count = (s: string) => cr.filter((r) => r.status === s).length;
  const confirmed = cr.filter((r) => r.status === "CONFIRMED");
  const committed = confirmed.reduce((a, r) => a + (r.agreed_fee ?? 0), 0);
  const headroom = confirmed.reduce((a, r) => a + (r.max_fee - (r.agreed_fee ?? 0)), 0);
  const openCount = cr.filter((r) => !FINAL.has(r.status)).length;
  const allFinal = cr.length > 0 && openCount === 0;
  const minsLeft = camp ? Math.max(0, Math.ceil((camp.startedAt + HARD_STOP_MIN * 60_000 - now) / 60_000)) : 0;
  const demo = cr.some(isDemo);

  useGSAP(
    () => {
      if (!data || reducedMotion()) return; // play once, when the campaign is known
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from("[data-hero-line]", { y: 28, opacity: 0, duration: 0.8, stagger: 0.08 })
        .from("[data-hero-ring]", { scale: 0.8, opacity: 0, rotate: -40, duration: 0.9 }, "<0.1")
        .from("[data-stat]", { y: 18, opacity: 0, duration: 0.6, stagger: 0.06 }, "<0.2")
        .from("[data-leaf]", { y: -30, rotate: -25, opacity: 0, duration: 1.4, ease: "elastic.out(1, 0.6)", stagger: 0.15 }, 0.1);
      gsap.to("[data-leaf]", { y: "+=8", rotate: "+=6", duration: 3.2, ease: "sine.inOut", yoyo: true, repeat: -1, stagger: 0.6, delay: 1.5 });
    },
    { scope: hero, dependencies: [!!data] },
  );

  return (
    <div className="flex flex-col gap-8">
      {/* Hero: the campaign the manager just uploaded, and how close it is to locked. */}
      <section ref={hero} className="relative overflow-hidden rounded-[28px] border border-border bg-card/70 p-6 shadow-[0_30px_60px_-40px_rgb(30_60_45/0.45)] backdrop-blur sm:p-8">
        <svg data-leaf className="pointer-events-none absolute -right-6 -top-8 size-40 opacity-70" viewBox="0 0 100 100" aria-hidden>
          <path d="M80 12C40 10 14 34 14 66c0 8 2 15 6 20 4-26 22-46 50-56-24 14-38 34-42 58 30 2 58-20 58-56 0-8-2-14-6-20z" fill="var(--leaf-soft)" />
        </svg>
        <svg data-leaf className="pointer-events-none absolute right-[210px] top-24 hidden size-16 opacity-80 lg:block" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="56" r="30" fill="var(--accent-soft)" />
          <path d="M50 8c10 16 22 28 22 44a22 22 0 01-44 0c0-16 12-28 22-44z" fill="color-mix(in oklab, var(--accent) 55%, transparent)" />
        </svg>

        <div className="relative grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="min-w-0">
            <p data-hero-line className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
              Glowleaf · creator collaborations
              {demo && <span className="rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[10px] tracking-wider text-foreground">DEMO DATA</span>}
            </p>
            <h1 data-hero-line className="mt-3 max-w-2xl font-display text-3xl font-semibold leading-[1.08] sm:text-[44px]">
              {camp ? camp.name.replace(/^\[DEMO\]\s*/i, "") : "Lock a campaign in a day, not nine."}
            </h1>
            <p data-hero-line className="mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
              {camp
                ? "Every creator is offered the standard fee, negotiated only up to the approved max, and ends confirmed or clearly accounted for."
                : "Upload a roster. Creators are offered their standard fee, never more than the approved max, and the manager hears back once."}
            </p>
            {camp && (
              <p data-hero-line className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-1.5 text-xs">
                <Clock3 className="size-3.5 text-leaf" aria-hidden />
                {allFinal ? "Every invitation is final: the summary has gone to the manager." : `${openCount} still in play · summary to the manager in ${minsLeft} min at most`}
              </p>
            )}
          </div>
          <div data-hero-ring className="justify-self-center">
            <LockRing
              total={cr.length}
              parts={[
                { key: "c", value: count("CONFIRMED"), color: "var(--status-good)", label: "Confirmed" },
                { key: "e", value: count("ESCALATED"), color: "var(--status-warning)", label: "Escalated" },
                { key: "d", value: count("DECLINED"), color: "var(--status-critical)", label: "Declined" },
                { key: "n", value: count("NO_RESPONSE"), color: "var(--status-neutral)", label: "No response" },
              ]}
            />
          </div>
        </div>

        <div className="relative mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Confirmed" value={confirmed.length} sub={`of ${cr.length} creators`} tone="var(--status-good)" />
          <Stat label="Committed fees" value={committed} format={(n) => inr(Math.round(n))} sub={`${inr(headroom)} under approved max`} tone="var(--leaf)" />
          <Stat label="Needs your decision" value={count("ESCALATED")} sub="exclusivity, ad rights" tone="var(--status-warning)" />
          <Stat label="Still being chased" value={openCount} sub="one reminder each, then closed" tone="var(--status-open)" />
        </div>
      </section>

      {error && (
        <Card><CardContent className="flex items-center gap-2 text-sm"><AlertTriangle className="size-4" style={{ color: "var(--status-critical)" }} aria-hidden /> {error}</CardContent></Card>
      )}
      {data?.halted && (
        <Card><CardContent className="flex items-center gap-2 text-sm"><AlertTriangle className="size-4" style={{ color: "var(--status-warning)" }} aria-hidden /> Automation halted: manager corrections at {(data.halted.rate * 100).toFixed(0)}% (limit 20%). Replies are escalated and uploads refused until cleared.</CardContent></Card>
      )}
      {data?.cost.killed && (
        <Card><CardContent className="flex items-center gap-2 text-sm"><AlertTriangle className="size-4" style={{ color: "var(--status-critical)" }} aria-hidden /> AI kill switch is on for today ({inr(data.cost.today_inr, 2)} spent). Replies go to the manager.</CardContent></Card>
      )}

      {/* The live negotiation pipeline. */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold">Negotiation pipeline</h2>
            <p className="text-sm text-muted-foreground">Cards move as creators reply. Click one to see its emails, or to decide an escalation.</p>
          </div>
          <div role="tablist" aria-label="View" className="inline-flex rounded-full border border-border bg-card p-0.5">
            {([["board", "Board", KanbanSquare], ["table", "Table", Rows3]] as const).map(([k, label, Icon]) => (
              <button
                key={k}
                role="tab"
                aria-selected={view === k}
                onClick={() => setView(k)}
                className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm text-muted-foreground", view === k && "bg-primary text-primary-foreground")}
              >
                <Icon className="size-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </div>
        {view === "board" ? (
          <PipelineBoard rows={rows} now={now} onOpen={(r, focus) => setOpen({ id: r.id, focus })} captureRef={flip} />
        ) : (
          <InvitationsTable rows={rows} now={now} onOpen={(r, focus) => setOpen({ id: r.id, focus })} />
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col gap-6">
          <UploadCard onDone={reload} />
          <Card>
            <CardHeader>
              <CardTitle>Today&apos;s capacity</CardTitle>
              <CardDescription>Resend free tier: 100 emails a day. Above 20 invitations a day follow-ups may slip; above 25 an upload is refused.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4">
              <Meter label="Invitations" value={data?.today.invitations ?? 0} max={data?.today.invitations_max ?? 25} warn={data?.today.invitations_warn_above ?? 20} />
              <Meter label="Emails" value={data?.today.emails ?? 0} max={data?.today.email_ceiling ?? 100} warn={90} />
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--status-good)] opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-[var(--status-good)]" />
              </span>
              Live activity
            </CardTitle>
            <CardDescription>
              Every email the system sends{data?.email_mode === "sandbox" ? " (sandbox: stored, not delivered)" : ""}. Subjects start with the invite ID.
            </CardDescription>
          </CardHeader>
          <CardContent className="py-1">
            <ActivityFeed now={now} />
          </CardContent>
        </Card>
      </section>

      {data && (
        <div className="flex flex-wrap gap-1.5">
          <Pill>email: {data.email_mode}</Pill>
          <Pill>store: {data.storage}</Pill>
          <Pill>labeler: {data.labeler}</Pill>
          {data.commit && <Pill>build {data.commit.slice(0, 7)}</Pill>}
        </div>
      )}

      {open && <InvitationSheet id={open.id} focus={open.focus} sandbox={data?.email_mode === "sandbox"} onClose={close} onChanged={reload} />}
    </div>
  );
}

function Meter({ label, value, max, warn }: { label: string; value: number; max: number; warn: number }) {
  const pct = Math.min(100, (value / max) * 100);
  const tone = value > max ? "var(--status-critical)" : value > warn ? "var(--status-warning)" : "var(--leaf)";
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums">
          <span className="font-display text-xl font-semibold text-foreground">{value}</span> / {max}
        </span>
      </div>
      <div className="relative mt-2 h-2 rounded-full bg-muted" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: tone }} />
        <div className="absolute -top-0.5 h-3 w-px bg-foreground/40" style={{ left: `${(warn / max) * 100}%` }} title={`warning above ${warn}`} />
      </div>
    </div>
  );
}
