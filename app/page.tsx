"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { Plus, ShieldAlert } from "lucide-react";
import { CampaignCard, SampleBadge, type CampaignSummary } from "@/components/campaign-card";
import { CountUp } from "@/components/count-up";
import { MailRow, type MailItem } from "@/components/activity-feed";
import { gsap, reducedMotion, useEnter, useGSAP } from "@/components/motion";
import { Reveal } from "@/components/reveal";
import { NewCampaign } from "@/components/new-campaign";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePoll } from "@/components/use-poll";
import { inr, timeAgo } from "@/lib/utils";

interface Overview {
  now: string;
  email_mode: string;
  totals: { campaigns: number; active_campaigns: number; creators: number; creators_in_campaigns: number; confirmed: number; committed_inr: number; under_max_inr: number; needs_decision: number; in_play: number; sample: boolean };
  campaigns: CampaignSummary[];
  needs_decision: { id: string; invite_id: string; creator_name: string; campaign_id: string | null; campaign: string; reason: string | null; at: string | null }[];
  activity: MailItem[];
}

function Kpi({ label, value, sub, tone, format }: { label: string; value: number; sub: string; tone: string; format?: (n: number) => string }) {
  return (
    <div data-kpi className="rounded-2xl border border-border bg-card/85 p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><span className="size-1.5 rounded-full" style={{ background: tone }} aria-hidden />{label}</div>
      <div className="mt-1 font-display text-3xl font-semibold tabular-nums"><CountUp value={value} format={format} /></div>
      <div className="text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

export default function OverviewPage() {
  const { data, error } = usePoll<Overview>("/api/overview", 15000);
  const [creating, setCreating] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const now = data ? Date.parse(data.now) : 0;
  const t = data?.totals;
  const campaigns = data?.campaigns ?? [];
  const active = campaigns.filter((c) => c.phase !== "Locked");
  const done = campaigns.filter((c) => c.phase === "Locked");

  useGSAP(
    () => {
      if (!data || reducedMotion()) return;
      gsap.from("[data-kpi], [data-card]", { y: 24, opacity: 0, scale: 0.97, duration: 0.6, ease: "power3.out", stagger: 0.05, clearProps: "opacity,scale" });
    },
    { scope: root, dependencies: [!!data] },
  );
  useEnter(root, "[data-item]", !!data);

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Glowleaf · creator collaborations {t?.sample && <SampleBadge />}</p>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">Overview</h1>
          <p className="text-sm text-muted-foreground">Every campaign at a glance. Open one to see its negotiation pipeline.</p>
        </div>
        <Button onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden /> New campaign</Button>
      </div>

      {error && <p role="alert" className="text-sm">{error}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Active campaigns" value={t?.active_campaigns ?? 0} sub={`${t?.campaigns ?? 0} in total`} tone="var(--status-open)" />
        <Kpi label="Creators in the bank" value={t?.creators ?? 0} sub={`${t?.creators_in_campaigns ?? 0} invited so far`} tone="var(--leaf)" />
        <Kpi label="Deals confirmed" value={t?.confirmed ?? 0} sub={`${t?.in_play ?? 0} still in play`} tone="var(--status-good)" />
        <Kpi label="Committed fees" value={t?.committed_inr ?? 0} format={(n) => inr(Math.round(n))} sub={`${inr(t?.under_max_inr ?? 0)} under approved max`} tone="var(--accent)" />
        <Kpi label="Needs your decision" value={t?.needs_decision ?? 0} sub="exclusivity, ad rights" tone="var(--status-warning)" />
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-2xl font-semibold">Running now</h2>
          <Link href="/campaigns" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">All campaigns</Link>
        </div>
        {active.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{active.map((c) => <CampaignCard key={c.id} c={c} />)}</div>
        ) : (
          <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{data ? "No campaign is running. Start one from the creator bank, or upload a roster on the Campaigns page." : "Loading…"}</CardContent></Card>
        )}
      </section>

      <Reveal className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldAlert className="size-4" style={{ color: "var(--status-warning)" }} aria-hidden /> Needs your decision</CardTitle>
            <CardDescription>The system neither agreed nor refused these. Open one to read the creator&apos;s message.</CardDescription>
          </CardHeader>
          <CardContent className="max-h-80 overflow-y-auto py-1">
            {data?.needs_decision.length ? (
              <ul className="divide-y divide-border/70">
                {data.needs_decision.map((e) => (
                  <li key={e.id} data-item>
                    <Link href={e.campaign_id ? `/campaigns/${e.campaign_id}?open=${e.id}` : "/campaigns"} className="flex items-center gap-3 py-2.5 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{e.creator_name}</span> <span className="font-mono text-xs text-muted-foreground">{e.invite_id}</span>
                        <span className="block truncate text-xs text-muted-foreground">{(e.reason ?? "").replace(/^out_of_brief:/, "").replace(/_/g, " ")} · {e.campaign}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{e.at && now ? timeAgo(e.at, now) : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Nothing waiting for you.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Latest emails</CardTitle>
            <CardDescription>The last few emails across all campaigns{data?.email_mode === "sandbox" ? " (sandbox: stored, not delivered)" : ""}.</CardDescription>
          </CardHeader>
          <CardContent className="max-h-80 overflow-y-auto py-1">
            <ol>{(data?.activity ?? []).map((m) => <MailRow key={m.id} m={m} now={now} />)}</ol>
            {data && !data.activity.length && <p className="py-6 text-center text-sm text-muted-foreground">No emails yet.</p>}
          </CardContent>
        </Card>
      </Reveal>

      {done.length > 0 && (
        <Reveal className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-semibold">Locked</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{done.map((c) => <CampaignCard key={c.id} c={c} />)}</div>
        </Reveal>
      )}

      {creating && <NewCampaign onClose={() => setCreating(false)} />}
    </div>
  );
}
