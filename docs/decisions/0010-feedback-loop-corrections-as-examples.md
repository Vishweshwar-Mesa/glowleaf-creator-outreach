# ADR 0010: Manager corrections feed back into the labeler as examples
- **Status:** accepted (2026-12-02)
- **Context:** Mihir's six-step loop (Act, Signal, Capture, Store, Retrieve, Apply). Corrections were captured and stored but only drove the G-k halt; the same mislabel could repeat.
- **Decision:**
  - **Signal:** a manager correction (the right final status for an invitation).
  - **Capture/Store:** the `corrections` row stays linked to its invitation; at retrieval it is joined to the last labelled creator reply. The correct status maps to an intent (CONFIRMED → accept, DECLINED → decline, ESCALATED → out_of_brief; NO_RESPONSE has no reply intent and is skipped). Corrections that agree with the original label add nothing.
  - **Retrieve:** keyword retrieval (BM25-style IDF overlap on stemmed content words, top 3, minimum score 0.34). No embeddings: exact words decide intent here ("yes" vs "no"), and the pool is small.
  - **Apply:** examples go into the model prompt as `<example intent="…">` blocks before the reply (still untrusted text; never fees, rules or deliverables: G-b). Offline, a near-identical corrected reply (score ≥ 0.75) supplies the intent. Each use is logged (`feedback_applied`; labeler suffix `+fbN`).
- **Dashboard:** `/api/status.feedback` and the "Feedback loop" card on the Cost & quality page show one number per step, for debugging in order.
- **Consequences:** corrections now improve labelling and still count toward the 20 % halt (G-k). A wrong correction would teach a wrong example; the manager can correct again (newest correction per invitation wins).
