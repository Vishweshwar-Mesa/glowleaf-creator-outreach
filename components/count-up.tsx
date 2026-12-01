"use client";
import { useRef } from "react";
import { gsap, reducedMotion, useGSAP } from "./motion";

/** A number that tweens from its previous value to the new one. */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString("en-IN"), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  useGSAP(
    () => {
      const o = { n: last.current };
      last.current = value;
      if (reducedMotion()) {
        if (el.current) el.current.textContent = format(value);
        return;
      }
      gsap.to(o, { n: value, duration: 1.1, ease: "power2.out", onUpdate: () => { if (el.current) el.current.textContent = format(o.n); } });
    },
    { dependencies: [value] },
  );
  return <span ref={el} className={className}>{format(0)}</span>;
}
