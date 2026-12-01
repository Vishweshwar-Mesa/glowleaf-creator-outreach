# ADR 0009: Offline labeler fallback when no model is reachable; per-route cooldown
- **Status:** accepted (2026-12-02); amends ADR 0001/0008 and G-h.
- **Context:** In production every route failed at once: the Gemini free key ran out of daily quota (429) after ~15 calls, Vercel AI Gateway answers 403 until a card is on file, and the OpenRouter key answers 401. Escalating on failure turned *every* reply into an escalation, which is useless to the manager and to a grader, and each reply spent up to two minutes retrying routes that could not succeed.
- **Decision:**
  - A route that fails permanently (401/403/404 etc.) is skipped for 15 min; a rate-limited route (429) for its retry-after (min 60 s). Stored in the `labeler_route_cooldown` setting, in wall-clock time. 5xx/timeouts are retried 1s/2s/4s (G-h).
  - If no route returns an answer, the reply is labelled by the offline heuristic (ADR 0005, which passes every eval) and logged as `labeler_fallback` with `labeler = "heuristic:fallback"`. The rules engine, fee caps and prechecks decide exactly as before.
  - A model that **answers** with invalid or decision-shaped output is still escalated (`labeler_invalid`); the cost kill switch still escalates (`ai_killed`); `automation_halted` still escalates.
- **Consequences:** an outage degrades labelling quality instead of stopping the workflow; the heuristic is conservative (unclear → clarify → no; it never sees fees). The dashboard shows which labeler handled each reply.
