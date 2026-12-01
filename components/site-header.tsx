"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Outreach" },
  { href: "/cost", label: "Cost & quality" },
];

export function SiteHeader() {
  const path = usePathname();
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
          <span className="hidden text-sm text-muted-foreground sm:inline">Creator outreach</span>
        </Link>
        <nav className="flex items-center gap-1" aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={path === n.href ? "page" : undefined}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                path === n.href && "bg-primary text-primary-foreground hover:text-primary-foreground",
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
