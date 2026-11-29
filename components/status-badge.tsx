import { cn } from "@/lib/utils";

/** Status colour lives in the dot and a faint tint; the label stays in text ink (never colour alone). */
export const STATUS_META: Record<string, { label: string; color: string }> = {
  CONFIRMED: { label: "Confirmed", color: "var(--status-good)" },
  DECLINED: { label: "Declined", color: "var(--status-critical)" },
  NO_RESPONSE: { label: "No response", color: "var(--status-neutral)" },
  ESCALATED: { label: "Escalated", color: "var(--status-warning)" },
  INVITED: { label: "Invited", color: "var(--status-open)" },
  COUNTERED: { label: "Countered", color: "var(--status-open)" },
  CLARIFYING: { label: "Clarifying", color: "var(--status-open)" },
};

export function StatusDot({ status, className }: { status: string; className?: string }) {
  const m = STATUS_META[status] ?? STATUS_META.NO_RESPONSE;
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ background: m.color, boxShadow: `0 0 0 1px color-mix(in oklab, ${m.color} 60%, var(--foreground))` }}
    />
  );
}

export function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? { label: status, color: "var(--status-neutral)" };
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium text-foreground"
      style={{
        background: `color-mix(in oklab, ${m.color} 13%, transparent)`,
        borderColor: `color-mix(in oklab, ${m.color} 45%, var(--border))`,
      }}
    >
      <StatusDot status={status} />
      <span className="font-mono text-[11px] tracking-tight">{status}</span>
    </span>
  );
}
