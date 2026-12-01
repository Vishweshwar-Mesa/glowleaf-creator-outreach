"use client";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

if (typeof window !== "undefined") gsap.registerPlugin(Flip, useGSAP);

/** True when the viewer asked for less motion: animations then jump straight to their end state. */
export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export { gsap, Flip, useGSAP };
