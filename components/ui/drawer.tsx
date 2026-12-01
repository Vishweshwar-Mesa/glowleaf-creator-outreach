"use client";
import { useCallback, useEffect, useRef } from "react";
import { gsap, reducedMotion, useGSAP } from "../motion";
import { X } from "lucide-react";
import { Button } from "./button";

/** Right-hand panel: Escape or the backdrop closes it; focus moves into it on open. */
export function Drawer({ title, subtitle, onClose, children, footer, wide }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLButtonElement>(null);
  // Slide in on open; slide out before closing (Escape, backdrop, X).
  useGSAP(() => {
    if (reducedMotion()) return;
    gsap.from(backdrop.current, { opacity: 0, duration: 0.25 });
    gsap.from(panel.current, { xPercent: 100, duration: 0.45, ease: "power3.out" });
    gsap.from(panel.current?.querySelectorAll("[data-drawer-body] > *") ?? [], { opacity: 0, y: 12, duration: 0.4, stagger: 0.05, delay: 0.15, ease: "power2.out", clearProps: "all" });
  });
  const close = useCallback(() => {
    if (reducedMotion()) return onClose();
    gsap.to(backdrop.current, { opacity: 0, duration: 0.2 });
    gsap.to(panel.current, { xPercent: 100, duration: 0.3, ease: "power2.in", onComplete: onClose });
  }, [onClose]);
  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button ref={backdrop} className="absolute inset-0 cursor-default backdrop-blur-[2px]" style={{ background: "var(--overlay)" }} aria-label="Close" onClick={close} />
      <div ref={panel} tabIndex={-1} className={`relative flex h-full w-full flex-col border-l border-border bg-card shadow-xl outline-none ${wide ? "max-w-3xl" : "max-w-xl"}`}>
        <div className="flex items-start gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <Button variant="ghost" className="size-9 p-0" onClick={close} aria-label="Close panel"><X className="size-4" /></Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4" data-drawer-body>{children}</div>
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
