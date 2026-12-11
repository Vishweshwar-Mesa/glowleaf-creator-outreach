"use client";
import { BadgeCheck, Bell, CircleSlash, Handshake, Mail, MessageCircleQuestion, ScrollText, Send, ShieldAlert, Sparkles } from "lucide-react";
import { timeAgo } from "@/lib/utils";

export interface MailItem { id: string; kind: string; to: string; subject: string; created_at: string }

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
  summary_details: { icon: ScrollText, label: "Negotiation details", tone: "var(--leaf)" },
};

/** One outbound email: what kind, subject (starts with the invite ID), recipient, when. */
export function MailRow({ m, now }: { m: MailItem; now: number }) {
  const k = KIND[m.kind] ?? { icon: Mail, label: m.kind.charAt(0).toUpperCase() + m.kind.slice(1).replace(/_/g, " "), tone: "var(--status-neutral)" };
  const Icon = k.icon;
  return (
    <li className="flex items-start gap-3 border-b border-border/70 py-2.5 last:border-0">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${k.tone} 16%, transparent)` }}>
        <Icon className="size-3.5" style={{ color: k.tone }} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-[13px] font-medium">{k.label}</span>
          <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{now ? timeAgo(m.created_at, now) : ""}</span>
        </div>
        <div className="truncate text-xs text-muted-foreground" title={m.subject}>{m.subject}</div>
        <div className="truncate font-mono text-[10px] text-muted-foreground/80">to {m.to}</div>
      </div>
    </li>
  );
}
