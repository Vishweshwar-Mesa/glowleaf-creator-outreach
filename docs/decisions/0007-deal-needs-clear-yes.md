# ADR 0007: A fee ask is never a deal on its own; brief-covered asks are not escalated
- **Status:** accepted (2026-12-02)
- **Context:** The brief says "A deal exists only when a creator has clearly said yes to a specific fee", and that exclusivity or ad reuse go to the manager only "if the brief doesn't mention it". We used to confirm any ask within max straight away (e.g. "Can you do 15k?") and escalated exclusivity even when the deliverables already included it.
- **Decision:**
  - Labels: `accept` = a clear, unconditional yes (optionally naming a fee); `fee_request` = names a rate or asks without committing.
  - `accept` with a fee within max → CONFIRMED at that fee (a clear yes to a specific fee).
  - `fee_request` within max → new action `propose`: one email "We can do Rs X: please confirm", status COUNTERED, `offered_fee = X`. The deal is confirmed only on a later yes. A proposal is made once while the standard offer is on the table, or whenever the ask is below what is on the table (fees only go down, so it ends). Any other ask within max is unclear (ask once, then no). Above max is unchanged: one counter at max, then a polite no.
  - Exclusivity / ad reuse: the same regexes run over the invitation's `campaign` + `deliverables`. Topics found there are "covered": the reply precheck ignores them and a model flag for a covered topic is cleared (`withinBrief`). Uncovered topics and `other` still escalate.
- **Consequences:** one more creator email on the ask-within-max path (still ≤ 5 per creator). `propose` is fee-capped by `enforceCap` and the outbox (G-a). The LLM still never sees the deliverables or fees (G-b): coverage is decided in code. Evals E02/E03/E20 now include the "yes"; E23 (clear yes with a fee) and E24 (exclusivity in the brief) added.
