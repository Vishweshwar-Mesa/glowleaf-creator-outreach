"use client";
import { useCallback, useEffect, useState } from "react";

/** Fetch JSON on mount, then every `ms`; `reload()` refetches immediately. */
export function usePoll<T>(url: string | null, ms = 15000) {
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
