"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Mail, PlugZap, Send, ShieldCheck, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePoll } from "@/components/use-poll";

interface Conn {
  email_mode: "sandbox" | "live";
  email_provider: "resend" | "gmail";
  google_configured: boolean;
  gmail: { connected: boolean; email?: string; name?: string | null; connected_at?: string; scopes?: string[]; last_error?: string | null; last_polled_at?: string | null };
}

const CONNECT_ERRORS: Record<string, string> = {
  not_allowed: "That Google account is not the one allowed to send for Glowleaf. Connect the brand manager's account.",
  state_mismatch: "The connection took too long or was started in another tab. Please try again.",
  not_configured: "Google OAuth is not configured on this copy.",
  no_refresh_token: "Google did not grant offline access. Connect again and allow all permissions.",
  access_denied: "You cancelled on Google's screen.",
};

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "–");

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 border-b border-border/70 py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium">{v}</span>
    </div>
  );
}

function SettingsInner() {
  const p = useSearchParams();
  const { data, reload } = usePoll<Conn>("/api/connections", 30000);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const act = async (action: "test" | "disconnect") => {
    setBusy(true);
    const r = await fetch("/api/connections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? (action === "test" ? `Test email ${data?.email_mode === "live" ? "sent" : "stored (sandbox: not sent)"} to ${j.sent_to}.` : `Disconnected ${j.disconnected}.`) : `Error: ${j.error ?? r.status}`);
    setBusy(false);
    reload();
  };
  const g = data?.gmail;
  const live = data?.email_mode === "live";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Settings</h1>
        <p className="text-sm text-muted-foreground">How this copy of the app sends email.</p>
      </div>
      {p.get("missing") && <p role="alert" className="text-sm">Some permissions were not granted ({p.get("missing")}). Connect again and tick every box on Google&apos;s screen.</p>}
      {p.get("error") && <p role="alert" className="text-sm" style={{ color: "var(--status-critical)" }}>{CONNECT_ERRORS[p.get("error")!] ?? `Could not connect Gmail: ${p.get("error")}`}</p>}
      {p.get("connected") && <p role="status" className="text-sm">Gmail connected.</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-leaf" aria-hidden /> This workspace</CardTitle>
            <CardDescription>{live ? "Live: real creators and real email." : "Sandbox: emails are stored and shown, never sent. Used for grading, demos and tests."} No login on either copy.</CardDescription>
          </CardHeader>
          <CardContent>
            <Row k="Email mode" v={data ? (live ? "Live" : "Sandbox") : "…"} />
            <Row k="Sends through" v={data ? (data.email_provider === "gmail" ? "Your Gmail (Google OAuth)" : "Resend") : "…"} />

          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Mail className="size-4 text-leaf" aria-hidden /> Gmail connection</CardTitle>
            <CardDescription>Invitations go out from this inbox; creators&apos; replies are read from it every minute. Read-only: the app never changes or deletes mail.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {g?.connected ? (
              <>
                <p className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4" style={{ color: "var(--status-good)" }} aria-hidden /> Connected as {g.email}</p>
                <div>
                  <Row k="Connected" v={fmt(g.connected_at)} />
                  <Row k="Last inbox check" v={fmt(g.last_polled_at)} />
                  <Row k="Permissions" v={(g.scopes ?? []).filter((s) => s.includes("gmail")).map((s) => s.split("/").pop()).join(", ")} />
                </div>
                {g.last_error && <p role="alert" className="text-sm" style={{ color: "var(--status-critical)" }}>Problem: {g.last_error}. Reconnect below.</p>}
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" disabled={busy} onClick={() => act("test")}><Send className="size-4" aria-hidden /> Send me a test email</Button>
                  <a href="/api/auth/google/start?next=/settings" className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium hover:bg-muted"><PlugZap className="size-4" aria-hidden /> Reconnect</a>
                  <Button variant="ghost" disabled={busy} onClick={() => act("disconnect")}><Unplug className="size-4" aria-hidden /> Disconnect</Button>
                </div>
              </>
            ) : data?.google_configured ? (
              <a href="/api/auth/google/start?next=/settings" className="inline-flex h-10 w-fit items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground"><PlugZap className="size-4" aria-hidden /> Connect Gmail</a>
            ) : (
              <p className="text-sm text-muted-foreground">Google OAuth is not configured on this copy{live ? "" : " (the graded sandbox copy doesn't need it)"}.</p>
            )}
            {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsInner />
    </Suspense>
  );
}
