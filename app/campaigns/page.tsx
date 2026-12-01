"use client";
import { Suspense, useRef, useState } from "react";
import { useEnter } from "@/components/motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FileUp, Plus } from "lucide-react";
import { PhaseBadge, SampleBadge, StatusBar, type CampaignSummary } from "@/components/campaign-card";
import { NewCampaign } from "@/components/new-campaign";
import { UploadCard } from "@/components/upload-card";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Card } from "@/components/ui/card";
import { usePoll } from "@/components/use-poll";
import { inr } from "@/lib/utils";

const PHASES = ["All", "Collecting replies", "Needs your decision", "Locked"] as const;

function CampaignsInner() {
  const params = useSearchParams();
  const preset = params.get("creators")?.split(",").filter(Boolean);
  const { data, error, reload } = usePoll<{ campaigns: CampaignSummary[] }>("/api/campaigns", 15000);
  const [creating, setCreating] = useState(!!preset?.length);
  const [uploading, setUploading] = useState(false);
  const [phase, setPhase] = useState<(typeof PHASES)[number]>("All");
  const list = (data?.campaigns ?? []).filter((c) => phase === "All" || c.phase === phase);
  const table = useRef<HTMLTableSectionElement>(null);
  useEnter(table, "[data-row]", !!data);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">Campaigns</h1>
          <p className="text-sm text-muted-foreground">Start a campaign from the creator bank, or upload the Excel roster (Creators + Invitations sheets).</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setUploading(true)}><FileUp className="size-4" aria-hidden /> Upload roster</Button>
          <Button onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden /> New campaign</Button>
        </div>
      </div>

      <div role="tablist" aria-label="Filter by phase" className="flex flex-wrap gap-1">
        {PHASES.map((p) => (
          <button key={p} role="tab" aria-selected={phase === p} onClick={() => setPhase(p)} className={`rounded-full px-3 py-1 text-sm ${phase === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
            {p} <span className="tabular-nums opacity-70">{p === "All" ? data?.campaigns.length ?? 0 : data?.campaigns.filter((c) => c.phase === p).length ?? 0}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm">{error}</p>}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Campaign</th>
                <th className="px-3 py-2.5 font-medium">Phase</th>
                <th className="w-56 px-3 py-2.5 font-medium">Creators</th>
                <th className="px-3 py-2.5 text-right font-medium">Confirmed</th>
                <th className="px-3 py-2.5 text-right font-medium">Committed</th>
                <th className="px-5 py-2.5 font-medium">Post by</th>
              </tr>
            </thead>
            <tbody ref={table}>
              {list.map((c) => (
                <tr key={c.id} data-row className="border-b border-border last:border-0 hover:bg-muted/40">
                  <td className="px-5 py-3">
                    <Link href={`/campaigns/${c.id}`} className="font-medium underline-offset-4 hover:underline">{c.name}</Link> {c.is_sample && <SampleBadge />}
                    <div className="max-w-xs truncate text-xs text-muted-foreground">{c.product || c.deliverables}</div>
                  </td>
                  <td className="px-3 py-3"><PhaseBadge phase={c.phase} /></td>
                  <td className="px-3 py-3">
                    <StatusBar s={c.stats} height={6} />
                    <div className="mt-1 text-[11px] text-muted-foreground">{c.stats.total} creators · {c.stats.resolved_pct}% resolved</div>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{c.stats.confirmed}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{inr(c.stats.committed_inr)}{c.budget_inr ? <div className="text-[11px] text-muted-foreground">of {inr(c.budget_inr)}</div> : null}</td>
                  <td className="px-5 py-3 text-muted-foreground">{c.post_deadline}</td>
                </tr>
              ))}
              {!list.length && (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-muted-foreground">{data ? "No campaigns here yet." : "Loading…"}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {creating && <NewCampaign preset={preset} onClose={() => { setCreating(false); reload(); }} />}
      {uploading && (
        <Drawer title="Upload roster" subtitle="Each campaign name in the Invitations sheet becomes (or joins) a campaign; every creator goes into the bank." onClose={() => { setUploading(false); reload(); }}>
          <UploadCard onDone={reload} />
        </Drawer>
      )}
    </div>
  );
}

export default function CampaignsPage() {
  return (
    <Suspense>
      <CampaignsInner />
    </Suspense>
  );
}
