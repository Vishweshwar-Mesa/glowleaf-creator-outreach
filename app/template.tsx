"use client";
import { useRef } from "react";
import { gsap, reducedMotion, useGSAP } from "@/components/motion";

/** Re-mounts on every navigation: each page eases in. Transform is cleared so fixed drawers position correctly. */
export default function Template({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.fromTo(ref.current, { opacity: 0, y: 16, filter: "blur(4px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.5, ease: "power2.out", clearProps: "transform,filter" });
    },
    { scope: ref },
  );
  return <div ref={ref}>{children}</div>;
}
