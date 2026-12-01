import { afterEach, describe, expect, it, vi } from "vitest";
import { callOpenRouter, OPENROUTER_MODELS } from "@/lib/labeler/openrouter";
import { PermanentError } from "@/lib/retry";
import { freshUpload, reply } from "./helpers";

const ok = (content: string, extra: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ model: "google/gemini-3.8-flash", choices: [{ message: { content } }], usage: { prompt_tokens: 420, completion_tokens: 30, cost: 0.0005 }, ...extra }), { status: 200 });

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.OPENROUTER_API_KEY;
});

describe("OpenRouter labeler", () => {
  it("sends only the reply, asks for 3.8 then 3.6, and forces the label schema", async () => {
    let sent: Record<string, unknown> = {};
    const f = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
      sent = JSON.parse(String(init?.body));
      return ok('{"intent":"accept","fee":null,"out_of_brief":false,"out_of_brief_topic":null}');
    });
    const r = await callOpenRouter("k", "yes please", f as unknown as typeof fetch);
    expect(sent.models).toEqual([...OPENROUTER_MODELS]);
    expect(OPENROUTER_MODELS).toEqual(["google/gemini-3.8-flash", "google/gemini-3.6-flash"]);
    expect((sent.response_format as { type: string }).type).toBe("json_schema");
    expect(JSON.stringify(sent.messages)).not.toMatch(/14000|max_fee|10000/);
    expect(r).toMatchObject({ model: "google/gemini-3.8-flash", inputTokens: 420, outputTokens: 30, costUsd: 0.0005 });
  });

  it("bad key (401) is permanent, so no retries", async () => {
    const f = vi.fn(async () => new Response('{"error":"no auth"}', { status: 401 }));
    await expect(callOpenRouter("bad", "hi", f as unknown as typeof fetch)).rejects.toBeInstanceOf(PermanentError);
  });

  it("end to end: OPENROUTER_API_KEY drives labelling and logs the reported cost", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    const { store } = await freshUpload();
    vi.stubGlobal("fetch", vi.fn(async () => ok('{"intent":"fee_request","fee":12000,"out_of_brief":false,"out_of_brief_topic":null}')));
    const r = await reply(store, "INV-001", "I'd do it for twelve thousand");
    expect(r).toMatchObject({ status: "COUNTERED", labeler: "openrouter:google/gemini-3.8-flash" });
    const [call] = await store.listAiCalls("2000-01-01");
    expect(call).toMatchObject({ model: "google/gemini-3.8-flash", input_tokens: 420, output_tokens: 30, ok: true });
    expect(call.cost_inr).toBeCloseTo(0.0005 * 88, 4);
  });

  it("end to end: a model trying to decide is rejected → ESCALATED", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    const { store } = await freshUpload();
    vi.stubGlobal("fetch", vi.fn(async () => ok('{"intent":"accept","fee":50000,"out_of_brief":false,"out_of_brief_topic":null,"status":"CONFIRMED"}')));
    expect((await reply(store, "INV-001", "ok")).status).toBe("ESCALATED");
  });
});

describe("provider chain", () => {
  it("gateway failing falls through to the next route in the same attempt", async () => {
    process.env.AI_GATEWAY_API_KEY = "gw-key";
    process.env.OPENROUTER_API_KEY = "test-key";
    try {
      const { store } = await freshUpload();
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) =>
          url.includes("ai-gateway") ? new Response("busy", { status: 503 }) : ok('{"intent":"accept","fee":null,"out_of_brief":false,"out_of_brief_topic":null}'),
        ),
      );
      const r = await reply(store, "INV-001", "yes");
      expect(r).toMatchObject({ status: "CONFIRMED", labeler: "openrouter:google/gemini-3.8-flash" });
      expect((await store.listEvents()).filter((e) => e.type === "ai_call_failed").map((e) => e.detail.provider)).toEqual(["gateway"]);
    } finally {
      delete process.env.AI_GATEWAY_API_KEY;
    }
  });
});

describe("diagnostics", () => {
  it("failed AI calls record the provider error as an event", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    const { store } = await freshUpload();
    const f = vi.fn(async () => new Response('{"error":{"message":"User not found","code":401}}', { status: 401 }));
    vi.stubGlobal("fetch", f);
    // No model reachable → offline rules label it (not a blanket escalation); the failure is still recorded.
    expect(await reply(store, "INV-001", "yes")).toMatchObject({ status: "CONFIRMED", labeler: "heuristic:fallback" });
    expect((await store.listEvents()).some((e) => e.type === "labeler_fallback")).toBe(true);
    // The bad route cools down: the next reply does not call it again.
    const calls = f.mock.calls.length;
    await reply(store, "INV-002", "not sure yet");
    expect(f.mock.calls.length).toBe(calls);
    const ev = (await store.listEvents()).find((e) => e.type === "ai_call_failed");
    expect(String(ev?.detail.error)).toContain("User not found");
  });
  it("status reports key shape without values", async () => {
    process.env.OPENROUTER_API_KEY = "sk-or-v1-abc";
    const { store } = await freshUpload();
    const { buildStatus } = await import("@/lib/services/status");
    const s = await buildStatus(store);
    expect(s.keys.openrouter).toEqual({ set: true, prefix_ok: true, trimmed: true });
    expect(JSON.stringify(s)).not.toContain("sk-or-v1-abc");
  });
});
