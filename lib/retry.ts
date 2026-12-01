import { LIMITS } from "@/lib/config";

export const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class PermanentError extends Error {}

/** A transient error that says how long to wait (e.g. a 429 with "retry in 20s"). */
export class RateLimitError extends Error {
  constructor(message: string, readonly retryAfterMs: number) {
    super(message);
  }
}

/** Longest provider-requested wait we honour inside one request. */
export const MAX_RETRY_AFTER_MS = 30_000;

export interface RetryResult<T> {
  ok: boolean;
  value?: T;
  error?: string;
  attempts: number;
}

/**
 * G-h: one attempt + at most 3 retries with 1s/2s/4s backoff (or the provider's retry-after for a 429,
 * capped at 30 s). PermanentError stops immediately.
 * The caller escalates when ok === false.
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: { delays?: readonly number[]; sleep?: (ms: number) => Promise<void> } = {},
): Promise<RetryResult<T>> {
  const delays = opts.delays ?? LIMITS.RETRY_DELAYS_MS;
  const sleep = opts.sleep ?? realSleep;
  let lastError = "unknown";
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return { ok: true, value: await fn(attempt), attempts: attempt + 1 };
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      if (e instanceof PermanentError || attempt === delays.length) return { ok: false, error: lastError, attempts: attempt + 1 };
      const asked = e instanceof RateLimitError ? Math.min(e.retryAfterMs, MAX_RETRY_AFTER_MS) : 0;
      await sleep(Math.max(delays[attempt], asked));
    }
  }
  return { ok: false, error: lastError, attempts: delays.length + 1 };
}
