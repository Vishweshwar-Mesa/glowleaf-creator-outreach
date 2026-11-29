"use client";
import { ThemeProvider as NextThemes } from "next-themes";

/** Defaults to the system setting; the toggle's choice is remembered per browser (localStorage). */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemes attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange storageKey="glowleaf-theme">
      {children}
    </NextThemes>
  );
}
