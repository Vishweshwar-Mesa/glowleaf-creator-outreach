import { getVercelOidcToken } from "@vercel/oidc";
import { PermanentError } from "@/lib/retry";
import { callChat, type ChatRaw, type FetchFn } from "./openai-compat";
import type { Example } from "./examples";

/** Gemini via Vercel AI Gateway: same models as the direct route, served through Vercel's capacity. */
export const GATEWAY_MODELS = ["google/gemini-3.8-flash", "google/gemini-3.6-flash"] as const;
const URL = "https://ai-gateway.vercel.sh/v1/chat/completions";
const CALL_TIMEOUT_MS = 20000;

/** On Vercel the deployment signs in with its own OIDC token (no key to manage); AI_GATEWAY_API_KEY also works. */
export function gatewayAvailable(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.AI_GATEWAY_API_KEY || env.VERCEL === "1" || env.VERCEL_OIDC_TOKEN);
}

async function token(): Promise<string> {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  try {
    return await getVercelOidcToken();
  } catch (e) {
    throw new PermanentError(`gateway auth: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
  }
}

const overloaded = (e: unknown) => !(e instanceof PermanentError) || /gateway (404|429)/.test(String((e as Error).message));

/** 3.8 Flash first; if it is overloaded, slow or not offered, 3.6 Flash at once. */
export async function callGateway(reply: string, fetchFn?: FetchFn, examples: Example[] = []): Promise<ChatRaw> {
  const t = await token();
  let last: unknown;
  for (const model of GATEWAY_MODELS) {
    try {
      return await callChat({ name: "gateway", url: URL, token: t, model, reply, examples, timeoutMs: CALL_TIMEOUT_MS, fetchFn });
    } catch (e) {
      last = e;
      if (!overloaded(e)) throw e;
    }
  }
  throw last;
}
