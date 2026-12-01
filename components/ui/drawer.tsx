"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "./button";

/** Right-hand panel: Escape or the backdrop closes it; focus moves into it on open. */
export function Drawer({ title, subtitle, onClose, children, footer, wide }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 cursor-default" style={{ background: "var(--overlay)" }} aria-label="Close" onClick={onClose} />
      <div ref={panel} tabIndex={-1} className={`relative flex h-full w-full flex-col border-l border-border bg-card shadow-xl outline-none ${wide ? "max-w-3xl" : "max-w-xl"}`}>
        <div className="flex items-start gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <Button variant="ghost" className="size-9 p-0" onClick={onClose} aria-label="Close panel"><X className="size-4" /></Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-border bg-card px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export const inputCls = "h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-[var(--ring)]";
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
