import { afterEach, describe, expect, it, vi } from "vitest";
import { callGateway, gatewayAvailable } from "@/lib/labeler/gateway";
import { PermanentError } from "@/lib/retry";

const ok = (content: string, model = "google/gemini-3.8-flash") =>
  new Response(JSON.stringify({ model, choices: [{ message: { content } }], usage: { prompt_tokens: 300, completion_tokens: 20 } }), { status: 200 });

describe("Vercel AI Gateway labeler", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is available on Vercel or with a key, not locally", () => {
    expect(gatewayAvailable({})).toBe(false);
    expect(gatewayAvailable({ VERCEL: "1" })).toBe(true);
    expect(gatewayAvailable({ AI_GATEWAY_API_KEY: "k" })).toBe(true);
  });

  it("sends only the reply (G-b) and asks for 3.8 Flash first", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "test-key");
    const f = vi.fn(async () => ok('{"intent":"accept","fee":null,"out_of_brief":false,"out_of_brief_topic":null}'));
    const r = await callGateway("yes please", f as unknown as typeof fetch);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://ai-gateway.vercel.sh/v1/chat/completions");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("google/gemini-3.8-flash");
    expect(JSON.stringify(body)).not.toMatch(/max_fee|14000|standard_fee/);
    expect(r).toMatchObject({ model: "google/gemini-3.8-flash", inputTokens: 300, outputTokens: 20 });
  });

  it("falls back to 3.6 Flash when 3.8 is overloaded", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "test-key");
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(ok("{}", "google/gemini-3.6-flash"));
    const r = await callGateway("hi", f as unknown as typeof fetch);
    expect(r.model).toBe("google/gemini-3.6-flash");
    expect(JSON.parse(String((f.mock.calls[1] as unknown as [string, RequestInit])[1].body)).model).toBe("google/gemini-3.6-flash");
  });

  it("a bad key is permanent (no pointless retries)", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "bad");
    const f = vi.fn(async () => new Response("unauthorized", { status: 401 }));
    await expect(callGateway("hi", f as unknown as typeof fetch)).rejects.toBeInstanceOf(PermanentError);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
