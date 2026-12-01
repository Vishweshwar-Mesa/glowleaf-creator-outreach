"use client";
import { Suspense, useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, CalendarDays, KanbanSquare, Mail, Rows3, ScrollText, UserPlus } from "lucide-react";
import { MailRow, type MailItem } from "@/components/activity-feed";
import { PhaseBadge, SampleBadge, type CampaignStats } from "@/components/campaign-card";
import { InvitationSheet } from "@/components/invitation-sheet";
import { InvitationsTable, type InvitationRow } from "@/components/invitations-table";
import { LockRing } from "@/components/lock-ring";
import { NewCampaign } from "@/components/new-campaign";
import { PipelineBoard } from "@/components/pipeline-board";
import { Reveal } from "@/components/reveal";
import { CountUp } from "@/components/count-up";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePoll } from "@/components/use-poll";
import { cn, inr } from "@/lib/utils";

interface Detail {
  campaign: { id: string; name: string; product: string; deliverables: string; post_deadline: string; manager_email: string; budget_inr: number | null; is_sample: boolean; created_at: string };
  stats: CampaignStats;
  phase: string;
  invitations: InvitationRow[];
  activity: MailItem[];
  summaries: { id: string; to: string; subject: string; body: string; created_at: string }[];
  now: string;
  email_mode: string;
}

const HARD_STOP_MIN = 105;

function CampaignInner() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const flip = useRef<(() => void) | null>(null);
  const { data, error, reload } = usePoll<Detail>(`/api/campaigns/${id}`, 10000, flip);
  const [open, setOpen] = useState<{ id: string; focus: "emails" | "escalation" } | null>(params.get("open") ? { id: params.get("open")!, focus: "escalation" } : null);
  const [view, setView] = useState<"board" | "table">("board");
  const [adding, setAdding] = useState(false);
  const close = useCallback(() => setOpen(null), []);
  const now = data ? Date.parse(data.now) : 0;
  const c = data?.campaign;
  const s = data?.stats;
  const minsLeft = s?.started_at ? Math.max(0, Math.ceil((Date.parse(s.started_at) + HARD_STOP_MIN * 60_000 - now) / 60_000)) : 0;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/campaigns" className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" aria-hidden /> Campaigns</Link>
      {error && <p role="alert" className="text-sm">{error}</p>}

      <section className="grid gap-6 rounded-[24px] border border-border bg-card/70 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {data && <PhaseBadge phase={data.phase} />}
            {c?.is_sample && <SampleBadge />}
          </div>
          <h1 className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-4xl">{c?.name ?? "…"}</h1>
          {c && (
            <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {c.product && <div><dt className="inline text-muted-foreground">Product </dt><dd className="inline">{c.product}</dd></div>}
              <div><dt className="inline text-muted-foreground">Deliverables </dt><dd className="inline">{c.deliverables}</dd></div>
              <div className="inline-flex items-center gap-1"><CalendarDays className="size-3.5 text-muted-foreground" aria-hidden /><dt className="text-muted-foreground">Post by</dt><dd>{c.post_deadline}</dd></div>
              <div className="inline-flex items-center gap-1"><Mail className="size-3.5 text-muted-foreground" aria-hidden /><dt className="sr-only">Manager</dt><dd className="truncate">{c.manager_email}</dd></div>
            </dl>
          )}
          {s && (
            <p className="mt-3 text-xs text-muted-foreground">
              {s.open > 0 ? `${s.open} still in play · the manager's summary goes out within ${minsLeft} min` : "Every invitation is final; the summary has gone to the manager."}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAdding(true)} disabled={!c}><UserPlus className="size-4" aria-hidden /> Add creators</Button>
          </div>
        </div>
        {s && (
          <div className="flex items-center gap-6 justify-self-center">
            <LockRing size={128} total={s.total} parts={[
              { key: "c", value: s.confirmed, color: "var(--status-good)", label: "Confirmed" },
              { key: "e", value: s.escalated, color: "var(--status-warning)", label: "Needs you" },
              { key: "d", value: s.declined, color: "var(--status-critical)", label: "Declined" },
              { key: "n", value: s.no_response, color: "var(--status-neutral)", label: "No response" },
            ]} />
            <dl className="grid gap-2 text-sm">
              <div><dt className="text-xs text-muted-foreground">Confirmed</dt><dd className="font-display text-2xl font-semibold tabular-nums"><CountUp value={s.confirmed} /><span className="text-sm text-muted-foreground">/{s.total}</span></dd></div>
              <div><dt className="text-xs text-muted-foreground">Committed</dt><dd className="font-display text-2xl font-semibold tabular-nums"><CountUp value={s.committed_inr} format={(n) => inr(Math.round(n))} /></dd>{c?.budget_inr ? <dd className="text-[11px] text-muted-foreground">of {inr(c.budget_inr)} budget</dd> : null}</div>
            </dl>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold">Negotiation pipeline</h2>
            <p className="text-sm text-muted-foreground">Cards move as creators reply. Click one for its emails, or to decide an escalation.</p>
          </div>
          <div role="tablist" aria-label="View" className="inline-flex rounded-full border border-border bg-card p-0.5">
            {([["board", "Board", KanbanSquare], ["table", "Table", Rows3]] as const).map(([k, label, Icon]) => (
              <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm text-muted-foreground", view === k && "bg-primary text-primary-foreground")}>
                <Icon className="size-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </div>
        {view === "board" ? (
          <PipelineBoard rows={data?.invitations ?? []} now={now} onOpen={(r, focus) => setOpen({ id: r.id, focus })} captureRef={flip} />
        ) : (
          <InvitationsTable rows={data?.invitations ?? []} now={now} onOpen={(r, focus) => setOpen({ id: r.id, focus })} />
        )}
      </section>

      <Reveal>
      <Card data-summary>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ScrollText className="size-4 text-leaf" aria-hidden /> Manager summary</CardTitle>
          <CardDescription>One email, sent when every invitation is final (at the latest 105 minutes after the upload).</CardDescription>
        </CardHeader>
        <CardContent>
          {data?.summaries.length ? (
            data.summaries.map((m) => (
              <div key={m.id} className="rounded-xl border border-border bg-background/60 p-4">
                <div className="text-xs text-muted-foreground">To {m.to} · {new Date(m.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</div>
                <div className="mt-1 font-medium">Subject: {m.subject}</div>
                <pre className="mt-3 overflow-x-auto font-mono text-sm leading-relaxed">{m.body}</pre>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">{s && s.open > 0 ? `Not sent yet: ${s.open} invitation${s.open === 1 ? " is" : "s are"} still open.` : "Not sent yet."}</p>
          )}
        </CardContent>
      </Card>

      </Reveal>

      <Reveal>
      <Card>
        <CardHeader>
          <CardTitle>Latest emails in this campaign</CardTitle>
          <CardDescription>Every subject starts with the invite ID so the thread is easy to find.</CardDescription>
        </CardHeader>
        <CardContent className="max-h-72 overflow-y-auto py-1">
          <ol>{(data?.activity ?? []).map((m) => <MailRow key={m.id} m={m} now={now} />)}</ol>
          {data && !data.activity.length && <p className="py-6 text-center text-sm text-muted-foreground">No emails yet.</p>}
        </CardContent>
      </Card>
      </Reveal>

      {open && <InvitationSheet id={open.id} focus={open.focus} sandbox={data?.email_mode === "sandbox"} onClose={close} onChanged={reload} />}
      {adding && c && <NewCampaign existing={c} onClose={() => { setAdding(false); reload(); }} />}
    </div>
  );
}

export default function CampaignPage() {
  return (
    <Suspense>
      <CampaignInner />
    </Suspense>
  );
}
