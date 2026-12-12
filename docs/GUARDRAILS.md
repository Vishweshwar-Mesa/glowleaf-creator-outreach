# Guardrails

Each guardrail must exist in code **and** have a test or eval. "Verified" is filled in only after the test passes.

| ID | Guardrail | Where in code | Test / eval | Verified |
|---|---|---|---|---|
| G-a | Fee cap: never agree above `max_fee`; every outbound email body is scanned and blocked if any fee > `max_fee` | `lib/engine/rules.ts`, `lib/email/outbox.ts` (`assertFeeCap`) | `tests/rules.test.ts`, `tests/outbox.test.ts`, evals E04-E07 | ✅ 2026-11-29 |
| G-b | LLM never receives `max_fee`; output zod-validated; invalid → ESCALATED | `lib/labeler/*` | `tests/labeler.test.ts`, eval E13/E14 | ✅ 2026-11-29 |
| G-c | One counter, one clarification, one reminder per invitation (DB counters + CHECK ≤ 1, optimistic version) | `supabase/migrations/0001_init.sql`, `lib/engine/rules.ts` | `tests/rules.test.ts`, evals | ✅ 2026-11-29 |
| G-d | Opt-out stops all sending (status DECLINED + suppression list checked in outbox) | `lib/email/outbox.ts` | eval E12, `tests/outbox.test.ts` | ✅ 2026-11-29 |
| G-e | Incomplete file blocks all creator emails; manager told | `lib/input/parse.ts`, `lib/services/upload.ts` | evals E15-E18 | ✅ 2026-11-29 |
| G-f | Idempotency keys: upload (content hash) and every email (unique key) | `lib/services/upload.ts`, `lib/email/outbox.ts` | eval E21 | ✅ 2026-11-29 |
| G-g | Prompt injection in replies cannot change rules (LLM only labels; engine decides; fee clamp) | `lib/engine/rules.ts` | eval E13 | ✅ 2026-11-29 |
| G-h | Retry cap 3 with 1s/2s/4s backoff; dead routes cool down; if no model answers, offline labeler fallback (ADR 0009); invalid model output escalates | `lib/retry.ts` | `tests/retry.test.ts` | ✅ 2026-11-29 |
| G-i | Cost log per AI call; alert at `DAILY_COST_ALERT_INR`, kill at `DAILY_COST_KILL_INR` (stops AI, tells manager) | `lib/services/cost.ts` | `tests/cost.test.ts` | ✅ 2026-11-29 |
| G-j | Daily email ceiling (Resend 100/day): warn > 20 invitations/day; refuse > 25 in live mode (counts only invitations really emailed; ADR 0013); outbox hard cap | `lib/services/upload.ts`, `lib/email/outbox.ts` | `tests/outbox.test.ts` | ✅ 2026-11-29 |
| G-l | Inbound email acts only for the invitation's own creator address; signed webhook; Message-ID dedupe; reserved test domains never sent | `lib/services/inbound.ts`, `app/api/inbound/route.ts`, `lib/email/outbox.ts` | `tests/inbound.test.ts`, eval E50/E54 | ✅ 2026-12-02 |
| G-m | Live copy: only the allow-listed Google account can be connected as the sending Gmail; refresh token encrypted at rest; read-only inbox access; our own and manager emails never treated as replies (no login, by the owner's decision) | `lib/auth/*`, `lib/google/*`, `lib/services/gmail-*.ts` | `tests/live.test.ts` | ✅ 2026-12-02 |
| G-n | A deal needs a clear yes: a yes with new terms (payment upfront, "only if", "subject to") is clarified, a yes whose only condition is a fee is a fee ask; out-of-office auto-replies are logged only (no label, no email, reminder clock unchanged). Checked in code after the label, whatever labels the reply | `lib/labeler/precheck.ts` (`conditionalYes`, `isAutoReply`), `lib/services/replies.ts` | `tests/labeler.test.ts`, evals E60, E62, E32 | ✅ 2026-12-12 |
| G-k | Correction-rate kill switch: > 20% manager corrections (min 5 decisions) halts automation | `lib/services/corrections.ts` | `tests/corrections.test.ts` | ✅ 2026-11-29 |

## Audit log
- **2026-11-29 (step 3):** all 11 guardrails present in code. 70 unit tests pass; 22/22 evals pass against the local sandbox API (memory store, heuristic labeler). Notes:
  - G-e: when the Invitations sheet itself is missing there is no manager email to notify; the API response says so (`warnings`).
  - G-j: creator emails stop at 90/day (10 kept back for manager notices); manager emails stop at 100.
  - G-k: correction rate = distinct corrected invitations / invitations decided in the last 30 days, minimum 5 decisions before it can trip. Clear with `POST /api/tick {"clear_halt": true}` (needs TICK_SECRET).
  - Still to verify on the deployed stack: Supabase CHECK constraints (G-c) and the Gemini path with a real key (G-b, G-i).
- **2026-12-01:** G-b and G-h re-verified for the OpenRouter provider (`tests/openrouter.test.ts`): only the reply text is sent, strict schema plus zod, an extra `status` key → ESCALATED, a 401 is not retried. G-i logs OpenRouter's reported cost and the model actually used.
- **2026-12-01:** production evals 22/22 on Supabase (commit 0378df8). G-c: DB CHECK constraints confirmed present (`invitations_counter_count_check`, `_clarification_count_check`, `_reminder_count_check`). The Gemini/OpenRouter path is still unverified live (no key set yet).
- **2026-12-02:** G-a extended to the new `propose` action (`enforceCap` + outbox scan). G-b re-verified for Vercel AI Gateway (`tests/gateway.test.ts`: only the reply text is sent, no fee strings in the request). G-h: one attempt now tries every configured route in order (Gateway → Gemini → OpenRouter); retries 1s/2s/4s only on transient failures; 120 s overall deadline → escalate.
- **2026-12-02:** G-h amended (ADR 0009): no reachable model → offline heuristic label (`heuristic:fallback`), not a blanket escalation; permanent route failures cool down 15 min, 429s for their retry-after. Invalid model output, the cost kill switch and the correction-rate halt still escalate (tests in `tests/openrouter.test.ts`).
- **2026-12-02:** G-b re-verified with feedback examples in the prompt (`tests/feedback.test.ts`: no fee strings). New G-l for real email replies (ADR 0011). Evals expanded to 54 cases across five test types per rule (all pass locally).
- **2026-12-02:** G-j amended (ADR 0013): refusal above 25/day applies in live mode, counting only invitations that are really emailed; sandbox warns. Tests: `tests/flow.test.ts` (sandbox and live), eval E48/E49.
- **2026-12-02:** G-m added for the live copy (ADR 0014). The live schema is readable only by the service role (anon key → "permission denied for schema live", checked against production).
- **2026-12-02:** login gate removed at the owner's request (OAuth is only for sending/reading email). G-m now guards which Gmail can be connected; anyone with the live link can view it.
- **2026-12-11:** G-j limits now follow the sending service (`limitsFor`): Resend 20 warn / 25 max invitations, 100 emails a day; Gmail (live copy, the submitted link) 80 / 100 invitations, 500 emails a day (Workspace Gmail allows ~2,000).
- **2026-12-12:** G-n added after the Gemini maker-checker review: evals E60 (conditional yes was confirmed at 14000) and E62 (an out-of-office reply used the one clarification) failed before the fix. With the real Gemini labeler on the live copy, E24 showed a covered topic flagged by the model lost the creator's yes; `withinBrief` now re-reads the reply with the deterministic labeler in that case.
