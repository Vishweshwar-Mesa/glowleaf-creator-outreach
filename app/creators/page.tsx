"use client";
import { useMemo, useRef, useState } from "react";
import { useEnter } from "@/components/motion";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileUp, Megaphone, Search, UserPlus } from "lucide-react";
import { SampleBadge } from "@/components/campaign-card";
import type { BankCreator } from "@/components/new-campaign";
import { StatusDot, STATUS_META } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer, Field, inputCls } from "@/components/ui/drawer";
import { usePoll } from "@/components/use-poll";
import { cn, inr } from "@/lib/utils";

const compact = (n: number | null) => (n == null ? "–" : n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

function AddCreator({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ name: "", email: "", niche: "", city: "", platform: "Instagram", handle: "", followers: "", standard_fee: "", max_fee: "", tags: "", notes: "" });
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function save() {
    setBusy(true);
    const r = await fetch("/api/creators", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) onClose();
    else setErrors(j.errors ?? [j.error ?? `HTTP ${r.status}`]);
  }
  return (
    <Drawer title="Add creator" subtitle="Same email as an existing creator updates that creator." onClose={onClose} footer={<div className="flex justify-end"><Button disabled={busy || !f.name || !f.email || !f.standard_fee || !f.max_fee} onClick={save}>{busy ? "Saving…" : "Save to creator bank"}</Button></div>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input className={inputCls} value={f.name} onChange={set("name")} /></Field>
        <Field label="Email"><input type="email" className={inputCls} value={f.email} onChange={set("email")} /></Field>
        <Field label="Niche"><input className={inputCls} value={f.niche} onChange={set("niche")} placeholder="Skincare routines" /></Field>
        <Field label="City"><input className={inputCls} value={f.city} onChange={set("city")} placeholder="Mumbai" /></Field>
        <Field label="Platform">
          <select className={inputCls} value={f.platform} onChange={set("platform")}>{["Instagram", "YouTube", "Moj", "Josh", "LinkedIn", "Other"].map((p) => <option key={p}>{p}</option>)}</select>
        </Field>
        <Field label="Handle"><input className={inputCls} value={f.handle} onChange={set("handle")} placeholder="@handle" /></Field>
        <Field label="Followers"><input inputMode="numeric" className={inputCls} value={f.followers} onChange={set("followers")} /></Field>
        <Field label="Tags" hint="Comma separated"><input className={inputCls} value={f.tags} onChange={set("tags")} placeholder="vegan, oily skin" /></Field>
        <Field label="Standard fee (₹)" hint="What Glowleaf normally pays"><input inputMode="numeric" className={inputCls} value={f.standard_fee} onChange={set("standard_fee")} /></Field>
        <Field label="Approved max (₹)" hint="Never exceeded in negotiation"><input inputMode="numeric" className={inputCls} value={f.max_fee} onChange={set("max_fee")} /></Field>
        <div className="sm:col-span-2"><Field label="Notes"><textarea className={cn(inputCls, "h-16 py-2")} value={f.notes} onChange={set("notes")} /></Field></div>
      </div>
      {errors.length > 0 && <ul role="alert" className="mt-3 list-disc pl-5 text-sm text-muted-foreground">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
    </Drawer>
  );
}

function ImportCreators({ onClose }: { onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [out, setOut] = useState<{ added: number; errors: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch("/api/creators/import", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setOut({ added: j.added ?? 0, errors: j.errors ?? (j.error ? [j.error] : []) });
    setBusy(false);
  }
  return (
    <Drawer title="Import creators" subtitle="An export from your influencer marketplace or your own sheet (.xlsx or .csv)." onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <p>One creator per row. Required columns: <span className="font-mono">name, email, standard_fee, max_fee</span>. Optional: <span className="font-mono">niche, city, platform, handle, followers, tags, notes, creator_id</span>. Column names are matched loosely (&quot;Standard fee&quot; works). Existing emails are updated, not duplicated.</p>
        <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button className="w-fit" onClick={() => input.current?.click()} disabled={busy}><FileUp className="size-4" aria-hidden /> {busy ? "Importing…" : "Choose file"}</Button>
        {out && (
          <div role="status" className="rounded-xl border border-border bg-muted/50 p-3">
            <p className="flex items-center gap-2 font-medium"><CheckCircle2 className="size-4" style={{ color: "var(--status-good)" }} aria-hidden /> {out.added} creator{out.added === 1 ? "" : "s"} added or updated.</p>
            {out.errors.length > 0 && <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5 text-muted-foreground">{out.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          </div>
        )}
      </div>
    </Drawer>
  );
}

export default function CreatorsPage() {
  const router = useRouter();
  const { data, error, reload } = usePoll<{ creators: BankCreator[] }>("/api/creators", 30000);
  const [q, setQ] = useState("");
  const [niche, setNiche] = useState("All");
  const [platform, setPlatform] = useState("All");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [drawer, setDrawer] = useState<"add" | "import" | null>(null);
  const creators = useMemo(() => data?.creators ?? [], [data]);
  const niches = useMemo(() => ["All", ...[...new Set(creators.map((c) => c.niche).filter(Boolean))].sort()], [creators]);
  const platforms = useMemo(() => ["All", ...[...new Set(creators.map((c) => c.platform).filter(Boolean))].sort()], [creators]);
  const shown = creators.filter(
    (c) => (niche === "All" || c.niche === niche) && (platform === "All" || c.platform === platform) && (!q || `${c.name} ${c.email} ${c.handle} ${c.city} ${c.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())),
  );
  const body = useRef<HTMLTableSectionElement>(null);
  useEnter(body, "[data-row]", !!data);
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">Creator bank</h1>
          <p className="text-sm text-muted-foreground">Everyone Glowleaf works with, their approved fees, and every campaign they are in.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setDrawer("import")}><FileUp className="size-4" aria-hidden /> Import</Button>
          <Button variant="outline" onClick={() => setDrawer("add")}><UserPlus className="size-4" aria-hidden /> Add creator</Button>
          <Button disabled={!picked.size} onClick={() => router.push(`/campaigns?creators=${[...picked].join(",")}`)}><Megaphone className="size-4" aria-hidden /> Start campaign{picked.size ? ` (${picked.size})` : ""}</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <input className={cn(inputCls, "pl-8")} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, handle, city, tag" aria-label="Search creators" />
        </div>
        <select className={cn(inputCls, "w-auto")} value={niche} onChange={(e) => setNiche(e.target.value)} aria-label="Niche">{niches.map((n) => <option key={n}>{n}</option>)}</select>
        <select className={cn(inputCls, "w-auto")} value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Platform">{platforms.map((n) => <option key={n}>{n}</option>)}</select>
      </div>
      {error && <p role="alert" className="text-sm">{error}</p>}

      <Card className="overflow-hidden">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="sticky top-0 z-10 bg-card">
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="w-10 px-4 py-2.5"><span className="sr-only">Select</span></th>
                <th className="px-2 py-2.5 font-medium">Creator</th>
                <th className="px-3 py-2.5 font-medium">Niche · city</th>
                <th className="px-3 py-2.5 text-right font-medium">Followers</th>
                <th className="px-3 py-2.5 text-right font-medium">Standard → max</th>
                <th className="px-3 py-2.5 font-medium">Campaigns</th>
                <th className="px-4 py-2.5 text-right font-medium">Deals</th>
              </tr>
            </thead>
            <tbody ref={body}>
              {shown.map((c) => (
                <tr key={c.id} data-row className={cn("border-b border-border last:border-0", c.opted_out ? "opacity-60" : "hover:bg-muted/40")}>
                  <td className="px-4 py-2.5"><input type="checkbox" aria-label={`Select ${c.name}`} disabled={c.opted_out} checked={picked.has(c.id)} onChange={() => toggle(c.id)} className="size-4 accent-[var(--leaf)]" /></td>
                  <td className="px-2 py-2.5">
                    <div className="flex items-center gap-1.5 font-medium">{c.name} {c.is_sample && <SampleBadge />} {c.opted_out && <span className="rounded bg-muted px-1.5 text-[10px] text-muted-foreground">opted out</span>}</div>
                    <div className="text-xs text-muted-foreground">{[c.platform && `${c.platform} ${c.handle}`.trim(), c.email].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">{[c.niche, c.city].filter(Boolean).join(" · ") || "–"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{compact(c.followers)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{inr(c.standard_fee)} <span className="text-muted-foreground">→ {inr(c.max_fee)}</span></td>
                  <td className="px-3 py-2.5">
                    <div className="flex max-w-72 flex-wrap gap-1">
                      {c.campaigns.length ? c.campaigns.map((x) => (
                        <a key={x.invite_id + x.campaign} href={x.campaign_id ? `/campaigns/${x.campaign_id}` : "/campaigns"} title={`${x.invite_id} · ${STATUS_META[x.status]?.label ?? x.status}`} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] hover:bg-muted">
                          <StatusDot status={x.status} /> <span className="max-w-36 truncate">{x.campaign}</span>
                        </a>
                      )) : <span className="text-xs text-muted-foreground">not invited yet</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{c.deals}{c.avg_fee ? <div className="text-[11px] text-muted-foreground">avg {inr(c.avg_fee)}</div> : null}</td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={7} className="px-5 py-10 text-center text-muted-foreground">{data ? (creators.length ? "No creator matches." : "The bank is empty. Add or import creators.") : "Loading…"}</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-xs text-muted-foreground">{shown.length} of {creators.length} creators. Opted-out creators can&apos;t be selected: they are never emailed again.</p>

      {drawer === "add" && <AddCreator onClose={() => { setDrawer(null); reload(); }} />}
      {drawer === "import" && <ImportCreators onClose={() => { setDrawer(null); reload(); }} />}
    </div>
  );
}
