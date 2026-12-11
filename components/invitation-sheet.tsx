"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, TriangleAlert, X } from "lucide-react";
import { StatusBadge } from "./status-badge";
import { Button } from "./ui/button";
import { usePoll } from "./use-poll";
import { inr } from "@/lib/utils";

interface Email { id: string; kind: string; to: string; subject: string; body: string; status: string; created_at: string }
interface Reply { id: string; body: string; decision: string; labeler: string; created_at: string; from: string | null }
interface Detail {
  invitation: {
    id: string; invite_id: string; status: string; creator_name: string; creator_email: string; campaign: string; deliverables: string; post_deadline: string;
    standard_fee: number; max_fee: number; offered_fee: number; agreed_fee: number | null; counter_count: number; clarification_count: number; reminder_count: number;
    escalation_reason: string | null; manager_email: string;
  };
  emails: Email[];
  replies: Reply[];
}

const FINAL = ["CONFIRMED", "DECLINED", "NO_RESPONSE", "ESCALATED"];
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export function InvitationSheet({ id, focus, sandbox, onClose, onChanged }: { id: string; focus: "emails" | "escalation"; sandbox: boolean; onClose: () => void; onChanged: () => void }) {
  const { data, reload } = usePoll<Detail>(`/api/invitations/${id}`, 10000);
  const panel = useRef<HTMLDivElement>(null);
  const escRef = useRef<HTMLDivElement>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [correct, setCorrect] = useState("CONFIRMED");

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    if (focus === "escalation" && data) escRef.current?.scrollIntoView({ block: "start" });
  }, [focus, data]);

  async function post(url: string, body: unknown, done: string) {
    setBusy(true);
    setMsg(null);
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? done + (j.decision ? ` → ${j.decision}` : "") + (j.halted ? " · automation halted (correction rate)" : "") : `Error: ${j.error ?? r.status}`);
    setBusy(false);
    reload();
    onChanged();
  }

  const inv = data?.invitation;
  const escalation = data?.emails.find((e) => e.kind === "escalation");
  const timeline = data
    ? [...data.emails.filter((e) => e.kind !== "escalation").map((e) => ({ dir: "out" as const, at: e.created_at, e })), ...data.replies.map((r) => ({ dir: "in" as const, at: r.created_at, r }))].sort((a, b) => a.at.localeCompare(b.at))
    : [];

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={inv ? `${inv.invite_id} details` : "Invitation details"}>
      <button className="absolute inset-0 cursor-default" style={{ background: "var(--overlay)" }} aria-label="Close" onClick={onClose} />
      <div ref={panel} tabIndex={-1} className="relative flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-card shadow-xl outline-none">
        <div className="sticky top-0 z-10 flex items-start gap-3 border-b border-border bg-card px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold">{inv?.invite_id ?? "…"}</span>
              {inv && <StatusBadge status={inv.status} />}
            </div>
            {inv && <p className="mt-1 truncate text-sm text-muted-foreground">{inv.creator_name} · {inv.creator_email}</p>}
          </div>
          <Button variant="ghost" className="size-9 p-0" onClick={onClose} aria-label="Close panel"><X className="size-4" /></Button>
        </div>

        {inv && (
          <div className="flex flex-col gap-5 px-5 py-4 text-sm">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
              {[["Standard", inr(inv.standard_fee)], ["Max", inr(inv.max_fee)], ["On the table", inr(inv.offered_fee)], ["Agreed", inr(inv.agreed_fee)]].map(([k, v]) => (
                <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>
              ))}
              <div className="col-span-2 sm:col-span-4 text-xs text-muted-foreground">
                {inv.campaign} · {inv.deliverables} · post by {inv.post_deadline} · counters {inv.counter_count}/1 · clarifications {inv.clarification_count}/1 · reminders {inv.reminder_count}/1
              </div>
            </dl>

            {escalation && (
              <div ref={escRef} className="rounded-lg border p-3" style={{ borderColor: "color-mix(in oklab, var(--status-warning) 50%, var(--border))", background: "color-mix(in oklab, var(--status-warning) 8%, transparent)" }}>
                <p className="flex items-center gap-2 font-medium"><TriangleAlert className="size-4" aria-hidden /> Escalated to {escalation.to}</p>
                <p className="mt-1 font-mono text-xs">{escalation.subject}</p>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-muted-foreground">{escalation.body}</pre>
              </div>
            )}

            <section aria-label="Emails">
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Conversation</h3>
              <ol className="flex flex-col gap-2">
                {timeline.map((t) =>
                  t.dir === "out" ? (
                    <li key={t.e.id} className="rounded-lg border border-border p-3">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <ArrowUpRight className="size-3.5" aria-hidden /> To {t.e.to} · {fmt(t.at)} · {t.e.kind} · {t.e.status}
                      </div>
                      <p className="mt-1 font-medium">{t.e.subject}</p>
                      <pre className="mt-1 whitespace-pre-wrap font-sans text-xs text-muted-foreground">{t.e.body}</pre>
                    </li>
                  ) : (
                    <li key={t.r.id} className="rounded-lg border border-border bg-muted/50 p-3">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <ArrowDownLeft className="size-3.5" aria-hidden /> Creator reply · {fmt(t.at)} · labelled by {t.r.labeler} · decision <span className="font-mono">{t.r.decision}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap">{t.r.body}</p>
                    </li>
                  ),
                )}
              </ol>
            </section>

            {!FINAL.includes(inv.status) && (
              <section className="rounded-lg border border-dashed border-border p-3">
                <label htmlFor="sim" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Simulate a creator reply</label>
                <p className="mt-1 text-xs text-muted-foreground">{sandbox ? "Sandbox: the reply is processed like a real email; nothing is sent." : "Live: processed like a real email reply. The answer goes to the creator's real address (never to @example.com sample addresses)."}</p>
                <textarea id="sim" value={reply} onChange={(e) => setReply(e.target.value)} rows={3} placeholder="e.g. I'd do it for 12,000"
                  className="mt-2 w-full rounded-md border border-input bg-background p-2 text-sm" />
                <Button className="mt-2" disabled={busy || !reply.trim()} onClick={() => post("/api/replies", { invite_id: inv.invite_id, from: inv.creator_email, body: reply }, "Reply processed").then(() => setReply(""))}>
                  Send reply
                </Button>
              </section>
            )}

            {FINAL.includes(inv.status) && (
              <section className="rounded-lg border border-border p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Manager correction</p>
                <p className="mt-1 text-xs text-muted-foreground">If this outcome was wrong, record what it should have been. The AI learns from it (similar replies get that label next time); above 20% corrections, automation halts.</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label htmlFor="correct" className="sr-only">Correct status</label>
                  <select id="correct" value={correct} onChange={(e) => setCorrect(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {FINAL.filter((s) => s !== inv.status).map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <Button variant="outline" disabled={busy} onClick={() => post("/api/corrections", { invite_id: inv.invite_id, correct_status: FINAL.includes(correct) && correct !== inv.status ? correct : FINAL.find((s) => s !== inv.status) }, "Correction recorded")}>
                    Mark as wrong
                  </Button>
                </div>
              </section>
            )}
            {msg && <p role="status" className="text-xs text-muted-foreground">{msg}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
