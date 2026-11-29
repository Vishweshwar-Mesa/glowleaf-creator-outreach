import { LIMITS } from "@/lib/config";

export const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class PermanentError extends Error {}

export interface RetryResult<T> {
  ok: boolean;
  value?: T;
  error?: string;
  attempts: number;
}

/**
 * G-h: one attempt + at most 3 retries with 1s/2s/4s backoff. PermanentError stops immediately.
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
      await sleep(delays[attempt]);
    }
  }
  return { ok: false, error: lastError, attempts: delays.length + 1 };
}
