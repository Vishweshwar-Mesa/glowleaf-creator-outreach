"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/**
 * Fetch JSON on mount, then every `ms`; `reload()` refetches immediately.
 * `beforeData` (optional) runs right before new data is stored, e.g. to record layout for a Flip animation.
 */
export function usePoll<T>(url: string | null, ms = 15000, beforeData?: RefObject<(() => void) | null>) {
  const before = useRef(beforeData);
  useEffect(() => {
    before.current = beforeData;
  }, [beforeData]);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const load = () =>
      fetch(url, { cache: "no-store" })
        .then(async (r) => {
          const body = await r.json();
          if (!alive) return;
          if (!r.ok) setError(body?.error ?? `HTTP ${r.status}`);
          else {
            before.current?.current?.();
            setData(body);
            setError(null);
          }
        })
        .catch((e) => alive && setError(String(e)));
    load();
    const id = setInterval(load, ms);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [url, ms, tick]);
  return { data, error, reload };
}
