"use client";
import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp } from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { cn } from "@/lib/utils";

interface Result {
  httpStatus?: number;
  duplicate?: boolean;
  errors?: string[];
  warnings?: string[];
  invitations?: { invite_id: string }[];
  error?: string;
}

export function UploadCard({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ status: number; body: Result } | null>(null);
  const [drag, setDrag] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    setResult(null);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      setResult({ status: r.status, body: await r.json() });
      onDone();
    } catch (e) {
      setResult({ status: 0, body: { error: String(e) } });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const ok = result && (result.status === 201 || result.status === 200);
  const errs = result?.body.errors?.length ? result.body.errors : result?.body.error ? [result.body.error] : [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Upload roster</CardTitle>
        <CardDescription>
          Excel (.xlsx) or JSON with sheets <span className="font-mono">Creators</span> and <span className="font-mono">Invitations</span>. An incomplete
          file emails the manager and contacts no creator.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files?.[0];
            if (f) upload(f);
          }}
          className={cn(
            "flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-background/50 px-4 py-6 text-center transition-colors",
            drag && "border-[var(--leaf)] bg-leaf-soft/60",
          )}
        >
          <p className="text-sm text-muted-foreground">Drop the roster here, or</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <input
            ref={input}
            type="file"
            accept=".xlsx,.json,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            id="roster-file"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
          <Button onClick={() => input.current?.click()} disabled={busy}>
            <FileUp className="size-4" aria-hidden />
            {busy ? "Uploading…" : "Choose file"}
          </Button>
        </div>
          <p className="text-xs text-muted-foreground">
            Try it:{" "}
            <a href="/demo-roster.xlsx" download className="underline underline-offset-4 hover:text-foreground">demo roster (.xlsx, marked DEMO)</a>
            {" · "}
            <a href="/sample-roster.json" download className="underline underline-offset-4 hover:text-foreground">sample (.json)</a>
          </p>
        </div>
        {result && (
          <div role="status" className="rounded-lg border border-border bg-muted/50 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium">
              {ok ? (
                <CheckCircle2 className="size-4" style={{ color: "var(--status-good)" }} aria-hidden />
              ) : (
                <AlertTriangle className="size-4" style={{ color: "var(--status-critical)" }} aria-hidden />
              )}
              {result.body.duplicate
                ? "Already uploaded: nothing was sent again."
                : ok
                  ? `Accepted: ${result.body.invitations?.length ?? 0} invitations sent.`
                  : "Rejected: nothing was sent to creators."}
            </p>
            {errs.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted-foreground">
                {errs.map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
            {!!result.body.warnings?.length && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted-foreground">
                {result.body.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
