"use client";
import { useRef } from "react";
import { BadgeCheck, Bell, CircleSlash, Handshake, Mail, MessageCircleQuestion, ScrollText, Send, ShieldAlert, Sparkles } from "lucide-react";
import { usePoll } from "./use-poll";
import { gsap, reducedMotion, useGSAP } from "./motion";
import { timeAgo } from "@/lib/utils";

interface Email { id: string; kind: string; to: string; subject: string; created_at: string; status: string }

const KIND: Record<string, { icon: typeof Mail; label: string; tone: string }> = {
  invite: { icon: Send, label: "Invite", tone: "var(--status-open)" },
  reminder: { icon: Bell, label: "Reminder", tone: "var(--status-open)" },
  counter: { icon: Handshake, label: "Counter at max", tone: "var(--accent)" },
  propose: { icon: Sparkles, label: "Please confirm", tone: "var(--accent)" },
  clarify: { icon: MessageCircleQuestion, label: "Clarify", tone: "var(--accent)" },
  confirm: { icon: BadgeCheck, label: "Confirmed", tone: "var(--status-good)" },
  decline: { icon: CircleSlash, label: "Closed", tone: "var(--status-critical)" },
  holding: { icon: Mail, label: "Holding note", tone: "var(--status-warning)" },
  escalation: { icon: ShieldAlert, label: "Escalation", tone: "var(--status-warning)" },
  summary: { icon: ScrollText, label: "Summary", tone: "var(--leaf)" },
};

/** Newest outbound emails (sandbox stores them; live sends them). New items slide in at the top. */
export function ActivityFeed({ now, limit = 9 }: { now: number; limit?: number }) {
  const { data } = usePoll<{ emails: Email[] }>("/api/outbox", 10000);
  const list = [...(data?.emails ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit);
  const seen = useRef(new Set<string>());
  const root = useRef<HTMLOListElement>(null);
  const top = list[0]?.id;

  useGSAP(
    () => {
      const fresh = list.filter((e) => !seen.current.has(e.id)).map((e) => `[data-mail="${e.id}"]`);
      const first = seen.current.size === 0;
      list.forEach((e) => seen.current.add(e.id));
      if (!fresh.length || reducedMotion()) return;
      gsap.from(fresh.join(","), { x: first ? 0 : -16, y: first ? 10 : 0, opacity: 0, duration: 0.55, ease: "power2.out", stagger: 0.05 });
    },
    { scope: root, dependencies: [top, list.length] },
  );

  return (
    <ol ref={root} className="flex flex-col" aria-label="Recent emails">
      {list.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">No emails yet.</li>}
      {list.map((e) => {
        const k = KIND[e.kind] ?? { icon: Mail, label: e.kind, tone: "var(--status-neutral)" };
        const Icon = k.icon;
        return (
          <li key={e.id} data-mail={e.id} className="flex items-start gap-3 border-b border-border/70 py-2.5 last:border-0">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${k.tone} 16%, transparent)` }}>
              <Icon className="size-3.5" style={{ color: k.tone }} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-[13px] font-medium">{k.label}</span>
                <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{timeAgo(e.created_at, now)}</span>
              </div>
              <div className="truncate text-xs text-muted-foreground" title={e.subject}>{e.subject}</div>
              <div className="truncate font-mono text-[10px] text-muted-foreground/80">to {e.to}</div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
