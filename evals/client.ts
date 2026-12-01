/* eslint-disable @typescript-eslint/no-explicit-any */
/* Minimal HTTP client for the sandbox API used by the eval harness. */
export interface Api {
  base: string;
  upload(data: unknown, opts?: { idempotencyKey?: string }): Promise<{ status: number; body: any }>;
  uploadXlsx(buf: ArrayBuffer, name?: string): Promise<{ status: number; body: any }>;
  reply(invite_id: string, body: string, extra?: Record<string, unknown>): Promise<any>;
  tick(advance_minutes?: number): Promise<any>;
  status(): Promise<any>;
  outbox(q: Record<string, string>): Promise<any[]>;
  /** Any request, for grader-style calls (other field names, bad input). */
  raw(path: string, init?: RequestInit): Promise<{ status: number; body: any }>;
}

export function makeApi(base: string, tickSecret: string): Api {
  const call = async (path: string, init?: RequestInit) => {
    const r = await fetch(base + path, init);
    const text = await r.text();
    let body: any;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: r.status, body };
  };
  return {
    base,
    upload: (data, opts = {}) =>
      call("/api/upload", {
        method: "POST",
        headers: { "content-type": "application/json", ...(opts.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}) },
        body: JSON.stringify(data),
      }),
    uploadXlsx: (buf, name = "roster.xlsx") => {
      const fd = new FormData();
      fd.append("file", new Blob([buf]), name);
      return call("/api/upload", { method: "POST", body: fd });
    },
    reply: async (invite_id, body, extra = {}) => {
      // Free-tier model keys allow only a few calls a minute: EVAL_REPLY_PAUSE_MS spaces replies out.
      const pause = Number(process.env.EVAL_REPLY_PAUSE_MS || 0);
      if (pause) await new Promise((r) => setTimeout(r, pause));
      return (await call("/api/replies", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite_id, body, ...extra }) })).body;
    },
    tick: async (advance_minutes = 0) => {
      const r = await call("/api/tick", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${tickSecret}` },
        body: JSON.stringify({ advance_minutes }),
      });
      if (r.status !== 200) throw new Error(`tick failed ${r.status}: ${JSON.stringify(r.body)}`);
      return r.body;
    },
    status: async () => (await call("/api/status")).body,
    outbox: async (q) => (await call("/api/outbox?" + new URLSearchParams(q).toString())).body.emails,
    raw: call,
  };
}
