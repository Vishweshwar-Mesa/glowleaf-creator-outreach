"use client";
import { Suspense, useRef } from "react";
import { gsap, reducedMotion, useGSAP } from "./motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/campaigns", label: "Campaigns" },
  { href: "/creators", label: "Creators" },
  { href: "/cost", label: "Cost & quality" },
  { href: "/guide", label: "Guide" },
  { href: "/settings", label: "Settings" },
];
const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

function NavLinks({ path, pill }: { path: string | null; pill?: boolean }) {
  return (
    <>
      {NAV.map((n) => {
        const active = path !== null && isActive(path, n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            data-active={active || undefined}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative z-10 rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors duration-300 hover:text-foreground",
              active && "text-primary-foreground hover:text-primary-foreground",
              active && !pill && "bg-primary",
            )}
          >
            {n.label}
          </Link>
        );
      })}
    </>
  );
}

/** Reads the URL, so it sits inside <Suspense>. The active highlight slides from link to link. */
function ActiveNav() {
  const path = usePathname();
  const wrap = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  useGSAP(
    () => {
      const a = wrap.current?.querySelector<HTMLElement>("[data-active]");
      if (!a || !pill.current) return gsap.set(pill.current, { opacity: 0 });
      const to = { x: a.offsetLeft, width: a.offsetWidth, opacity: 1 };
      if (reducedMotion() || !pill.current.dataset.placed) {
        gsap.set(pill.current, to);
        pill.current.dataset.placed = "1";
      } else gsap.to(pill.current, { ...to, duration: 0.45, ease: "power3.out" });
    },
    { scope: wrap, dependencies: [path] },
  );
  return (
    <div ref={wrap} className="relative flex items-center gap-1">
      <span ref={pill} aria-hidden className="absolute left-0 top-0 h-full rounded-full bg-primary opacity-0 shadow-[0_6px_16px_-8px_var(--leaf)]" />
      <NavLinks path={path} pill />
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/70 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_var(--leaf)] transition-transform group-hover:rotate-12">
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
              <path d="M19 4C11 4 5 9 5 15c0 2 .6 3.6 1.6 4.7C7.4 14 11 10.4 16 8.6 11.6 11.4 9 15 8.2 19.6 14.6 19.8 20 15 20 8c0-1.5-.3-2.8-1-4z" fill="currentColor" />
            </svg>
          </span>
          <span className="font-display text-lg font-semibold leading-none">Glowleaf</span>
          <span className="hidden text-sm text-muted-foreground xl:inline">Creator outreach</span>
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Main">
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNav />
          </Suspense>
        </nav>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
