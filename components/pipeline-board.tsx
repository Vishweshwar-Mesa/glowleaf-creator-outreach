"use client";
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { MailOpen, MessageCircleQuestion, TriangleAlert } from "lucide-react";
import type { InvitationRow } from "./invitations-table";
import { STATUS_META } from "./status-badge";
import { Flip, gsap, reducedMotion, useGSAP } from "./motion";
import { cn, inr, timeAgo } from "@/lib/utils";

/** Pipeline lanes in the order a deal travels. Open statuses share "Negotiating". */
const LANES = [
  { key: "INVITED", title: "Invited", hint: "Offer sent at the standard fee", match: ["INVITED"], color: "var(--status-open)" },
  { key: "NEGOTIATING", title: "Negotiating", hint: "Counter, proposal or clarification out", match: ["COUNTERED", "CLARIFYING"], color: "var(--accent)" },
  { key: "CONFIRMED", title: "Confirmed", hint: "Clear yes to a specific fee", match: ["CONFIRMED"], color: "var(--status-good)" },
  { key: "ESCALATED", title: "Needs you", hint: "Exclusivity, ad rights or no model", match: ["ESCALATED"], color: "var(--status-warning)" },
  { key: "DECLINED", title: "Declined", hint: "No, over max, unclear twice or opted out", match: ["DECLINED"], color: "var(--status-critical)" },
  { key: "NO_RESPONSE", title: "No response", hint: "One reminder, then closed", match: ["NO_RESPONSE"], color: "var(--status-neutral)" },
] as const;

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const AVATARS = [
  "linear-gradient(135deg, var(--leaf-soft), color-mix(in oklab, var(--leaf) 45%, var(--card)))",
  "linear-gradient(135deg, var(--accent-soft), color-mix(in oklab, var(--accent) 50%, var(--card)))",
  "linear-gradient(135deg, color-mix(in oklab, #d98a8a 35%, var(--card)), color-mix(in oklab, var(--accent) 35%, var(--card)))",
  "linear-gradient(135deg, color-mix(in oklab, var(--status-open) 30%, var(--card)), var(--leaf-soft))",
];
const hash = (s: string) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);

function sub(r: InvitationRow): { icon?: React.ReactNode; text: string } {
  switch (r.status) {
    case "COUNTERED":
      return { icon: <MailOpen className="size-3" aria-hidden />, text: r.offered_fee > r.standard_fee ? `${inr(r.offered_fee)} on the table` : "Offer on the table" };
    case "CLARIFYING":
      return { icon: <MessageCircleQuestion className="size-3" aria-hidden />, text: "Asked once to clarify" };
    case "ESCALATED":
      return { icon: <TriangleAlert className="size-3" aria-hidden />, text: (r.escalation_reason ?? "manager decision").replace(/^out_of_brief:/, "").replace(/_/g, " ") };
    default:
      return { text: STATUS_META[r.status]?.label ?? r.status };
  }
}

/** Where the fee sits between 0 and the approved max: standard tick, current/agreed fill. */
function FeeBar({ r }: { r: InvitationRow }) {
  const fee = r.agreed_fee ?? r.offered_fee;
  const pct = Math.min(100, (fee / r.max_fee) * 100);
  const std = Math.min(100, (r.standard_fee / r.max_fee) * 100);
  const above = fee > r.standard_fee;
  return (
    <div className="mt-2.5">
      <div className="flex items-baseline justify-between text-[11px] text-muted-foreground">
        <span className={cn("tabular-nums", r.agreed_fee !== null && "font-semibold text-foreground")}>{inr(fee)}</span>
        <span className="tabular-nums">max {inr(r.max_fee)}</span>
      </div>
      <div className="relative mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div data-fee-fill className="h-full rounded-full" style={{ width: `${pct}%`, background: above ? "var(--accent)" : "var(--leaf)" }} />
        <div className="absolute top-0 h-full w-px bg-foreground/40" style={{ left: `${std}%` }} title="standard fee" />
      </div>
    </div>
  );
}

function DealCard({ r, now, onOpen }: { r: InvitationRow; now: number; onOpen: (r: InvitationRow, focus: "emails" | "escalation") => void }) {
  const s = sub(r);
  return (
    <button
      data-flip-id={r.id}
      onClick={() => onOpen(r, r.status === "ESCALATED" ? "escalation" : "emails")}
      className="group w-full rounded-xl border border-border bg-card p-3 text-left shadow-[0_1px_0_rgb(0_0_0/0.03)] transition-[box-shadow,transform,border-color] hover:-translate-y-0.5 hover:border-[color-mix(in_oklab,var(--leaf)_35%,var(--border))] hover:shadow-[0_10px_24px_-12px_rgb(30_50_40/0.35)]"
    >
      <div className="flex items-start gap-2.5">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-foreground ring-1 ring-border"
          style={{ background: AVATARS[hash(r.creator_name) % AVATARS.length] }}
          aria-hidden
        >
          {initials(r.creator_name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium" title={r.creator_name}>{r.creator_name}</div>
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-[11px] text-muted-foreground">{r.invite_id}</span>
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
        {s.icon}
        <span className="truncate">{s.text.charAt(0).toUpperCase() + s.text.slice(1)}</span>
        <span className="ml-auto shrink-0">{timeAgo(r.closed_at ?? r.created_at, now)}</span>
      </div>
      <FeeBar r={r} />
    </button>
  );
}

export function PipelineBoard({
  rows,
  now,
  onOpen,
  captureRef,
}: {
  rows: InvitationRow[];
  now: number;
  onOpen: (r: InvitationRow, focus: "emails" | "escalation") => void;
  /** The page calls this right before new data renders, so cards can glide from their old lane. */
  captureRef: RefObject<(() => void) | null>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const state = useRef<Flip.FlipState | null>(null);
  const lastSig = useRef("");
  const lastStatus = useRef(new Map<string, string>());
  const sig = rows.map((r) => `${r.id}:${r.status}`).sort().join("|");

  useEffect(() => {
    captureRef.current = () => {
      if (root.current && !reducedMotion()) state.current = Flip.getState(root.current.querySelectorAll("[data-flip-id]"));
    };
    return () => {
      captureRef.current = null;
    };
  }, [captureRef]);

  // First paint: lanes rise in, cards cascade.
  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from("[data-lane]", { y: 24, opacity: 0, duration: 0.7, ease: "power3.out", stagger: 0.07 });
    },
    { scope: root },
  );

  // Every update: cards that changed status travel to their new lane; new cards bloom in.
  useLayoutEffect(() => {
    const st = state.current;
    state.current = null;
    const changed = lastSig.current !== "" && lastSig.current !== sig;
    lastSig.current = sig;
    const now = new Map(sig ? sig.split("|").map((p) => p.split(":") as [string, string]) : []);
    const moved = [...now].filter(([id, st]) => lastStatus.current.has(id) && lastStatus.current.get(id) !== st).map(([id]) => id);
    lastStatus.current = now;
    if (!st || !root.current || !changed) return; // polls with no status change do not animate
    Flip.from(st, {
      targets: root.current.querySelectorAll("[data-flip-id]"),
      duration: 0.7,
      ease: "power2.inOut",
      absolute: false,
      zIndex: 20,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.85, y: 14 }, { opacity: 1, scale: 1, y: 0, duration: 0.6, ease: "back.out(1.6)", stagger: 0.05 }),
      onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.85, duration: 0.3 }),
      onComplete: () => {
        // The card that just changed lane glows once, so the eye follows it.
        for (const id of moved) {
          const el = root.current?.querySelector<HTMLElement>(`[data-flip-id="${id}"]`);
          if (el) gsap.fromTo(el, { boxShadow: "0 0 0 3px color-mix(in oklab, var(--accent) 70%, transparent)" }, { boxShadow: "0 0 0 0px transparent", duration: 1.4, ease: "power2.out", clearProps: "boxShadow" });
        }
      },
    });
  }, [sig]);

  const sorted = [...rows].sort((a, b) => a.invite_id.localeCompare(b.invite_id));
  return (
    <div ref={root} className="board-scroll -mx-4 flex items-start gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-6 lg:overflow-visible">
      {LANES.map((lane) => {
        const items = sorted.filter((r) => (lane.match as readonly string[]).includes(r.status));
        return (
          <section
            key={lane.key}
            data-lane
            aria-label={`${lane.title}: ${items.length}`}
            className="flex w-[240px] shrink-0 flex-col rounded-2xl border border-border/70 bg-[color-mix(in_oklab,var(--muted)_55%,transparent)] p-2 lg:w-auto"
          >
            <header className="flex items-center gap-2 px-1.5 pb-2 pt-1">
              <span className="size-2 rounded-full" style={{ background: lane.color }} aria-hidden />
              <h3 className="text-[13px] font-semibold">{lane.title}</h3>
              <span className="ml-auto rounded-full bg-card px-2 text-xs tabular-nums text-muted-foreground ring-1 ring-border">{items.length}</span>
            </header>
            <p className="px-1.5 pb-2 text-[11px] leading-snug text-muted-foreground">{lane.hint}</p>
            <div className="flex max-h-[440px] min-h-24 flex-col gap-2 overflow-y-auto overscroll-contain pr-0.5 [scrollbar-width:thin]">
              {items.map((r) => (
                <DealCard key={r.id} r={r} now={now} onOpen={onOpen} />
              ))}
              {items.length === 0 && <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-border py-6 text-[11px] text-muted-foreground">empty</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
