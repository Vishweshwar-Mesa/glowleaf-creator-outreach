"use client";
import type { RefObject } from "react";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

if (typeof window !== "undefined") gsap.registerPlugin(Flip, ScrollTrigger, useGSAP);

/** True when the viewer asked for less motion: animations then jump straight to their end state. */
export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Cascade elements in once, the first time their data is ready (table rows, list items).
 * Props are cleared afterwards so later polls never leave anything half-faded.
 */
export function useEnter(scope: RefObject<HTMLElement | null>, selector: string, ready: boolean) {
  useGSAP(
    () => {
      if (!ready || reducedMotion()) return;
      gsap.from(selector, { opacity: 0, y: 10, duration: 0.45, ease: "power2.out", stagger: 0.03, clearProps: "opacity,transform" });
    },
    { scope, dependencies: [ready] },
  );
}

export { gsap, Flip, ScrollTrigger, useGSAP };
