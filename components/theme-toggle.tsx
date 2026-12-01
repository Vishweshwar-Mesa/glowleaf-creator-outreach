"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useRef, useSyncExternalStore } from "react";
import { gsap, reducedMotion } from "./motion";

const ORDER = ["system", "light", "dark"] as const;
const subscribe = () => () => {};

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const current = (mounted ? theme : "system") as (typeof ORDER)[number];
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
  const Icon = current === "light" ? Sun : current === "dark" ? Moon : Monitor;
  const icon = useRef<HTMLSpanElement>(null);
  const click = () => {
    setTheme(next);
    if (!reducedMotion()) gsap.fromTo(icon.current, { rotate: -120, scale: 0.5 }, { rotate: 0, scale: 1, duration: 0.6, ease: "back.out(2)" });
  };
  return (
    <button
      type="button"
      onClick={click}
      className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-foreground hover:bg-muted"
      aria-label={`Theme: ${current}. Switch to ${next}.`}
      title={`Theme: ${current} (click for ${next})`}
    >
      <span ref={icon} className="inline-flex"><Icon className="size-4" aria-hidden /></span>
      <span className="capitalize">{current}</span>
    </button>
  );
}
