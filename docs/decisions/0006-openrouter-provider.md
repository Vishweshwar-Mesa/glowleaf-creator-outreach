# ADR 0006: Gemini via OpenRouter as a second provider
- **Status:** accepted (2026-12-01)
- **Context:** The owner has an OpenRouter key rather than a Google AI Studio key, but wants Gemini 3.6 or 3.8 Flash.
- **Decision:** Provider order is (1) `GEMINI_API_KEY` → direct Gemini `gemini-3.8-flash`; (2) `OPENROUTER_API_KEY` → OpenRouter with `models: ["google/gemini-3.8-flash", "google/gemini-3.6-flash"]` (OpenRouter falls back to 3.6 if 3.8 is unavailable); (3) neither → offline heuristic (local/CI). Same system prompt, same JSON schema (`response_format: json_schema`, strict), same zod validation, same retry/escalate path. OpenRouter 4xx errors other than 408/429 are permanent (no retry) and escalate.
- **Cost:** the call's USD cost reported by OpenRouter (`usage.cost`) is logged; the price table in `lib/pricing.ts` is the fallback. The model actually used is logged per call.
- **Consequences:** G-b is unchanged (only the reply text leaves the system). One new env name, `OPENROUTER_API_KEY`, beyond Mesa's list.
