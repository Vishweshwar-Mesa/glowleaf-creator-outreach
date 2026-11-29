# Guardrails

Each guardrail must exist in code **and** have a test or eval. "Verified" is filled in only after the test passes.

| ID | Guardrail | Where in code | Test / eval | Verified |
|---|---|---|---|---|
| G-a | Fee cap: never agree above `max_fee`; every outbound email body is scanned and blocked if any fee > `max_fee` | `lib/engine/rules.ts`, `lib/email/outbox.ts` (`assertFeeCap`) | `tests/rules.test.ts`, `tests/outbox.test.ts`, evals E04-E07 | pending |
| G-b | LLM never receives `max_fee`; output zod-validated; invalid → ESCALATED | `lib/labeler/*` | `tests/labeler.test.ts`, eval E13/E14 | pending |
| G-c | One counter, one clarification, one reminder per invitation (DB counters + CHECK ≤ 1, optimistic version) | `supabase/migrations/0001_init.sql`, `lib/engine/rules.ts` | `tests/rules.test.ts`, evals | pending |
| G-d | Opt-out stops all sending (status DECLINED + suppression list checked in outbox) | `lib/email/outbox.ts` | eval E12, `tests/outbox.test.ts` | pending |
| G-e | Incomplete file blocks all creator emails; manager told | `lib/input/parse.ts`, `lib/services/upload.ts` | evals E15-E18 | pending |
| G-f | Idempotency keys: upload (content hash) and every email (unique key) | `lib/services/upload.ts`, `lib/email/outbox.ts` | eval E21 | pending |
| G-g | Prompt injection in replies cannot change rules (LLM only labels; engine decides; fee clamp) | `lib/engine/rules.ts` | eval E13 | pending |
| G-h | Retry cap 3 with 1s/2s/4s backoff, then escalate | `lib/retry.ts` | `tests/retry.test.ts` | pending |
| G-i | Cost log per AI call; alert at `DAILY_COST_ALERT_INR`, kill at `DAILY_COST_KILL_INR` (stops AI, tells manager) | `lib/services/cost.ts` | `tests/cost.test.ts` | pending |
| G-j | Daily email ceiling (Resend 100/day): warn > 20 invitations/day, refuse > 25; outbox hard cap | `lib/services/upload.ts`, `lib/email/outbox.ts` | `tests/outbox.test.ts` | pending |
| G-k | Correction-rate kill switch: > 20% manager corrections (min 5 decisions) halts automation | `lib/services/corrections.ts` | `tests/corrections.test.ts` | pending |
