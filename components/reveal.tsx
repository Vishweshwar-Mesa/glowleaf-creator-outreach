"use client";
import { useRef } from "react";
import { gsap, reducedMotion, ScrollTrigger, useGSAP } from "./motion";

/** Fades a section up the first time it scrolls into view. */
export function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (!ref.current || reducedMotion()) return;
      gsap.fromTo(ref.current, { opacity: 0, y: 28 }, {
        opacity: 1, y: 0, duration: 0.7, delay, ease: "power3.out", clearProps: "transform",
        scrollTrigger: { trigger: ref.current, start: "top 92%", once: true },
      });
      return () => ScrollTrigger.getAll().forEach((t) => t.trigger === ref.current && t.kill());
    },
    { scope: ref },
  );
  return <div ref={ref} className={className}>{children}</div>;
}
