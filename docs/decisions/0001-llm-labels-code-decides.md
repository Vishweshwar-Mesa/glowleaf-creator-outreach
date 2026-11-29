# ADR 0001: The LLM labels, code decides
- **Status:** accepted (2026-11-29)
- **Context:** Fee rules are hard limits (never above `max_fee`, one counter). An LLM can be talked out of a rule by prompt injection.
- **Decision:** Gemini only returns `{intent, fee, out_of_brief}` and never sees `max_fee`. A pure function `decide()` picks every action. Deterministic regex pre-checks for opt-out and exclusivity/ad-reuse run first, so these safety paths never depend on the LLM. Invalid model output → ESCALATED.
- **Consequences:** Rules are unit-testable and auditable. The worst a mislabel can do is confirm at a fee ≤ max, or escalate.
