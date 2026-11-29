"use client";
import { useCallback, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { InvitationSheet } from "@/components/invitation-sheet";
import { InvitationsTable, type InvitationRow } from "@/components/invitations-table";
import { UploadCard } from "@/components/upload-card";
import { Card, CardContent } from "@/components/ui/card";
import { usePoll } from "@/components/use-poll";
import { inr } from "@/lib/utils";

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

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-border bg-card px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{children}</span>;
}

export default function Home() {
  const { data, error, reload } = usePoll<Status>("/api/status", 10000);
  const [open, setOpen] = useState<{ id: string; focus: "emails" | "escalation" } | null>(null);
  const now = data ? Date.parse(data.now) : 0;
  const close = useCallback(() => setOpen(null), []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Creator outreach</h1>
          <p className="text-sm text-muted-foreground">Invitations, replies and outcomes. The manager gets one summary within 2 hours of each upload.</p>
        </div>
        {data && (
          <div className="flex flex-wrap gap-1.5">
            <Pill>email: {data.email_mode}</Pill>
            <Pill>store: {data.storage}</Pill>
            <Pill>labeler: {data.labeler}</Pill>
            {data.commit && <Pill>build {data.commit.slice(0, 7)}</Pill>}
          </div>
        )}
      </div>

      {error && (
        <Card><CardContent className="flex items-center gap-2 text-sm"><AlertTriangle className="size-4" style={{ color: "var(--status-critical)" }} aria-hidden /> {error}</CardContent></Card>
      )}
      {data?.halted && (
        <Card><CardContent className="flex items-center gap-2 text-sm"><AlertTriangle className="size-4" style={{ color: "var(--status-warning)" }} aria-hidden /> Automation halted: manager corrections at {(data.halted.rate * 100).toFixed(0)}% (limit 20%). Replies are escalated and uploads refused until cleared.</CardContent></Card>
      )}
      {data?.cost.killed && (
        <Card><CardContent className="flex items-center gap-2 text-sm"><AlertTriangle className="size-4" style={{ color: "var(--status-critical)" }} aria-hidden /> AI kill switch is on for today ({inr(data.cost.today_inr, 2)} spent). Replies go to the manager.</CardContent></Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <UploadCard onDone={reload} />
        <Card>
          <CardContent className="flex h-full flex-col justify-center gap-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Invitations today</p>
              <p className="text-2xl font-semibold">{data?.today.invitations ?? "–"}<span className="text-sm font-normal text-muted-foreground"> / {data?.today.invitations_max ?? 25}</span></p>
              {data && data.today.invitations > data.today.invitations_warn_above && <p className="text-xs text-muted-foreground">Above {data.today.invitations_warn_above}: follow-ups may be delayed.</p>}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Emails today</p>
              <p className="text-2xl font-semibold">{data?.today.emails ?? "–"}<span className="text-sm font-normal text-muted-foreground"> / {data?.today.email_ceiling ?? 100}</span></p>
            </div>
          </CardContent>
        </Card>
      </div>

      <InvitationsTable rows={data?.invitations ?? []} now={now} onOpen={(r, focus) => setOpen({ id: r.id, focus })} />

      {open && (
        <InvitationSheet id={open.id} focus={open.focus} sandbox={data?.email_mode === "sandbox"} onClose={close} onChanged={reload} />
      )}
    </div>
  );
}
