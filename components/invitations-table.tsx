"use client";
import { useMemo, useState } from "react";
import { Mail, TriangleAlert } from "lucide-react";
import { StatusBadge, StatusDot, STATUS_META } from "./status-badge";
import { Card, CardFooter, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { cn, inr, timeAgo } from "@/lib/utils";

export interface InvitationRow {
  id: string;
  invite_id: string;
  creator_name: string;
  creator_email: string;
  campaign: string;
  status: string;
  standard_fee: number;
  max_fee: number;
  offered_fee: number;
  agreed_fee: number | null;
  escalation_reason: string | null;
  created_at: string;
  closed_at: string | null;
}

const FINAL = ["CONFIRMED", "DECLINED", "NO_RESPONSE", "ESCALATED"] as const;
const TABS = [{ key: "ALL", label: "All" }, { key: "OPEN", label: "Open" }, ...FINAL.map((s) => ({ key: s, label: STATUS_META[s].label }))];
const isOpen = (s: string) => !(FINAL as readonly string[]).includes(s);

export function InvitationsTable({ rows, now, onOpen }: { rows: InvitationRow[]; now: number; onOpen: (row: InvitationRow, focus: "emails" | "escalation") => void }) {
  const [tab, setTab] = useState("ALL");
  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: rows.length, OPEN: 0, CONFIRMED: 0, DECLINED: 0, NO_RESPONSE: 0, ESCALATED: 0 };
    for (const r of rows) c[isOpen(r.status) ? "OPEN" : r.status]++;
    return c;
  }, [rows]);
  const shown = rows.filter((r) => tab === "ALL" || (tab === "OPEN" ? isOpen(r.status) : r.status === tab));

  return (
    <Card className="overflow-hidden">
      <CardHeader className="gap-3">
        <div>
          <CardTitle>Invitations</CardTitle>
          <CardDescription>Each invitation ends in exactly one status. Fees never exceed the approved maximum.</CardDescription>
        </div>
        <div role="tablist" aria-label="Filter by status" className="-mb-1 flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
                tab === t.key && "bg-muted font-medium text-foreground",
              )}
            >
              {t.key !== "ALL" && t.key !== "OPEN" && <StatusDot status={t.key} />}
              {t.label}
              <span className="rounded bg-background px-1.5 text-xs tabular-nums text-muted-foreground">{counts[t.key]}</span>
            </button>
          ))}
        </div>
      </CardHeader>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-5 py-2.5 font-medium">Invitation</th>
              <th className="px-3 py-2.5 font-medium">Creator</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="px-3 py-2.5 text-right font-medium">Fee</th>
              <th className="px-3 py-2.5 font-medium">Updated</th>
              <th className="px-5 py-2.5 text-right font-medium"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-muted-foreground">
                  {rows.length === 0 ? "No invitations yet. Upload a roster to start." : "Nothing with this status."}
                </td>
              </tr>
            )}
            {shown.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/40">
                <td className="px-5 py-3 align-top">
                  <div className="font-mono text-xs font-medium">{r.invite_id}</div>
                  <div className="mt-0.5 max-w-[220px] truncate text-xs text-muted-foreground">{r.campaign}</div>
                </td>
                <td className="px-3 py-3 align-top">
                  <div className="font-medium">{r.creator_name}</div>
                  <div className="text-xs text-muted-foreground">{r.creator_email}</div>
                </td>
                <td className="px-3 py-3 align-top"><StatusBadge status={r.status} /></td>
                <td className="px-3 py-3 text-right align-top tabular-nums">
                  {r.agreed_fee !== null ? (
                    <span className="font-medium">{inr(r.agreed_fee)}</span>
                  ) : (
                    <span className="text-muted-foreground" title="Current offer">{inr(r.offered_fee)}</span>
                  )}
                  <div className="text-xs text-muted-foreground">max {inr(r.max_fee)}</div>
                </td>
                <td className="px-3 py-3 align-top text-xs text-muted-foreground">{timeAgo(r.closed_at ?? r.created_at, now)}</td>
                <td className="px-5 py-3 text-right align-top">
                  <div className="inline-flex gap-1">
                    <button onClick={() => onOpen(r, "emails")} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                      <Mail className="size-3.5" aria-hidden /> Emails
                    </button>
                    {r.status === "ESCALATED" && (
                      <button onClick={() => onOpen(r, "escalation")} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                        <TriangleAlert className="size-3.5" aria-hidden /> Escalation
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <CardFooter className="flex-wrap gap-x-5 gap-y-2 bg-muted/40 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{counts.ALL} invitations</span>
        {FINAL.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <StatusDot status={s} /> {STATUS_META[s].label} <span className="tabular-nums text-foreground">{counts[s]}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <StatusDot status="INVITED" /> Open <span className="tabular-nums text-foreground">{counts.OPEN}</span>
        </span>
      </CardFooter>
    </Card>
  );
}
