"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, FileUp, Search, Users } from "lucide-react";
import { UploadCard } from "./upload-card";
import { Drawer, Field, inputCls } from "./ui/drawer";
import { Button } from "./ui/button";
import { usePoll } from "./use-poll";
import { SampleBadge } from "./campaign-card";
import { cn, inr } from "@/lib/utils";

export interface BankCreator {
  id: string; code: string; name: string; email: string; niche: string; city: string; platform: string; handle: string; followers: number | null;
  standard_fee: number; max_fee: number; tags: string[]; is_sample: boolean; opted_out: boolean; deals: number; avg_fee: number | null;
  campaigns: { campaign_id: string | null; campaign: string; invite_id: string; status: string; agreed_fee: number | null }[];
}


/**
 * New campaign (or add creators to an existing one). Builds the same roster an Excel upload would and goes
 * through the same validation, opt-out, capacity and outbox checks.
 */
export function NewCampaign({ onClose, preset, existing }: { onClose: () => void; preset?: string[]; existing?: { id: string; name: string; product: string; deliverables: string; post_deadline: string; manager_email: string; budget_inr: number | null } }) {
  const router = useRouter();
  const { data } = usePoll<{ creators: BankCreator[] }>("/api/creators", 60000);
  // Daily invitation limit of the service that sends (Gmail live copy: 100; Resend/sandbox: 25).
  const { data: conn } = usePoll<{ email_provider: string }>("/api/connections", 300000);
  const MAX = conn?.email_provider === "gmail" ? 100 : 25;
  const [form, setForm] = useState({
    name: existing?.name ?? "",
    product: existing?.product ?? "",
    deliverables: existing?.deliverables ?? "1 Instagram Reel (30-60 s) + 2 Stories with link sticker",
    post_deadline: existing?.post_deadline ?? "",
    manager_email: existing?.manager_email ?? "",
    budget: existing?.budget_inr ? String(existing.budget_inr) : "",
  });
  const [picked, setPicked] = useState<Set<string>>(new Set(preset ?? []));
  const [q, setQ] = useState("");
  const [niche, setNiche] = useState("All");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  // Two ways to start a campaign: pick creators from the bank, or upload the Excel roster.
  const [mode, setMode] = useState<"bank" | "upload">("bank");
  const afterUpload = async (status: number) => {
    if (status !== 201) return; // the card shows what was wrong (or that it was a duplicate)
    const j = await fetch("/api/campaigns").then((r) => r.json()).catch(() => null);
    const newest = j?.campaigns?.[0];
    if (newest) setTimeout(() => { onClose(); router.push(`/campaigns/${newest.id}`); }, 1500);
  };

  const creators = useMemo(() => data?.creators ?? [], [data]);
  const inThis = (c: BankCreator) => !!existing && c.campaigns.some((x) => x.campaign_id === existing.id);
  const niches = useMemo(() => ["All", ...[...new Set(creators.map((c) => c.niche).filter(Boolean))].sort()], [creators]);
  const shown = creators.filter(
    (c) => (niche === "All" || c.niche === niche) && (!q || `${c.name} ${c.handle} ${c.city} ${c.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())),
  );
  const chosen = creators.filter((c) => picked.has(c.id));
  const low = chosen.reduce((a, c) => a + c.standard_fee, 0);
  const high = chosen.reduce((a, c) => a + c.max_fee, 0);

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else if (n.size < MAX) n.add(id);
      return n;
    });

  async function submit() {
    setBusy(true);
    setErrors([]);
    const r = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...form, budget_inr: form.budget ? Number(form.budget) : null, creator_ids: [...picked] }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok && j.campaign?.id) {
      onClose();
      router.push(`/campaigns/${j.campaign.id}`);
    } else setErrors(j.errors?.length ? j.errors : [j.error ?? `HTTP ${r.status}`]);
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <Drawer
      wide
      title={existing ? `Add creators to ${existing.name}` : "New campaign"}
      subtitle="Pick creators from the bank or upload the Excel roster. Each creator is emailed their standard fee; negotiation stays within their approved max."
      onClose={onClose}
      footer={
        mode === "upload" ? undefined : (
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-sm">
            <span className="font-medium">{picked.size}</span> selected
            {picked.size > 0 && <span className="text-muted-foreground"> · fees {inr(low)} to {inr(high)}</span>}
            {picked.size > MAX * 0.8 && <span className="text-muted-foreground"> · near today&apos;s limit of {MAX}</span>}
          </div>
          <Button className="ml-auto" disabled={busy || !picked.size || !form.name || !form.post_deadline || !form.manager_email} onClick={submit}>
            {busy ? "Sending invitations…" : `Send ${picked.size || ""} invitation${picked.size === 1 ? "" : "s"}`}
          </Button>
        </div>
        )
      }
    >
      <div className="flex flex-col gap-5">
        {!existing && (
          <div role="tablist" aria-label="How to add creators" className="inline-flex w-fit rounded-full border border-border bg-background p-0.5">
            {([["bank", "Choose from creator bank", Users], ["upload", "Upload roster (.xlsx)", FileUp]] as const).map(([k, label, Icon]) => (
              <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground", mode === k && "bg-primary text-primary-foreground")}>
                <Icon className="size-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>
        )}
        {mode === "upload" && !existing && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Upload the Excel roster with a <span className="font-mono">Creators</span> sheet and an <span className="font-mono">Invitations</span> sheet. Each campaign name in it becomes a campaign, every creator joins the bank, and invitations go out at once. An incomplete file sends nothing and tells the manager what is wrong.
            </p>
            <UploadCard onDone={afterUpload} />
          </div>
        )}
        {mode === "bank" && !existing && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Campaign name"><input className={inputCls} value={form.name} onChange={set("name")} placeholder="Monsoon SPF 50 launch" /></Field>
            <Field label="Product"><input className={inputCls} value={form.product} onChange={set("product")} placeholder="Daily Defence SPF 50" /></Field>
            <div className="sm:col-span-2">
              <Field label="Deliverables" hint="Mention exclusivity or paid-ad usage here if the campaign includes them; otherwise such asks go to you.">
                <textarea className={cn(inputCls, "h-16 py-2")} value={form.deliverables} onChange={set("deliverables")} />
              </Field>
            </div>
            <Field label="Post by"><input type="date" className={inputCls} value={form.post_deadline} onChange={set("post_deadline")} /></Field>
            <Field label="Manager email" hint="Escalations and the summary go here."><input type="email" className={inputCls} value={form.manager_email} onChange={set("manager_email")} placeholder="brand.manager@glowleaf.in" /></Field>
            <Field label="Budget (₹, optional)"><input inputMode="numeric" className={inputCls} value={form.budget} onChange={set("budget")} placeholder="150000" /></Field>
          </div>
        )}

        {mode === "bank" && (
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-semibold">Choose creators</h3>
            <span className="text-xs text-muted-foreground">from the creator bank · up to {MAX} a day</span>
          </div>
          <div className="mb-2 flex flex-wrap gap-2">
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
              <input className={cn(inputCls, "pl-8")} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, handle, city, tag" aria-label="Search creators" />
            </div>
            <select className={cn(inputCls, "w-auto")} value={niche} onChange={(e) => setNiche(e.target.value)} aria-label="Niche">
              {niches.map((n) => <option key={n}>{n}</option>)}
            </select>
          </div>
          <ul className="max-h-[46vh] divide-y divide-border overflow-y-auto rounded-xl border border-border">
            {shown.map((c) => {
              const blocked = c.opted_out || inThis(c);
              return (
                <li key={c.id}>
                  <label className={cn("flex items-center gap-3 px-3 py-2 text-sm", blocked ? "opacity-50" : "cursor-pointer hover:bg-muted/50")}>
                    <input type="checkbox" disabled={blocked} checked={picked.has(c.id)} onChange={() => toggle(c.id)} className="size-4 accent-[var(--leaf)]" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 font-medium">{c.name} {c.is_sample && <SampleBadge />}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[c.niche, c.city, c.platform && `${c.platform}${c.handle ? ` ${c.handle}` : ""}`, c.followers ? `${(c.followers / 1000).toFixed(0)}k followers` : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                      {c.opted_out ? "opted out" : inThis(c) ? "already in" : <>{inr(c.standard_fee)}<br />max {inr(c.max_fee)}</>}
                    </span>
                  </label>
                </li>
              );
            })}
            {!shown.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{creators.length ? "No creator matches." : "The creator bank is empty. Add creators first."}</li>}
          </ul>
        </div>
        )}

        {errors.length > 0 && (
          <div role="alert" className="rounded-xl border border-border bg-muted/50 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4" style={{ color: "var(--status-critical)" }} aria-hidden /> Nothing was sent.</p>
            <ul className="mt-1 list-disc pl-5 text-muted-foreground">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
        )}
      </div>
    </Drawer>
  );
}
