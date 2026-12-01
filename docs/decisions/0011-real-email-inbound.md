# ADR 0011: Real email replies via Resend inbound; reserved domains never sent
- **Status:** accepted (2026-12-02)
- **Context:** The owner chose real email for grading. The brief: "Creators are reachable by email only." Until now replies came only through the API/simulator.
- **Decision:**
  - Outbound (live): Resend from `RESEND_FROM` (a verified sending domain), `RESEND_REPLY_TO` set to an address on the Resend receiving domain.
  - Inbound: Resend `email.received` webhook → `POST /api/inbound`, verified with `RESEND_WEBHOOK_SECRET` (Svix signature). The webhook has metadata only, so the body is fetched with the Receiving API (`emails.receiving.get`). Text is preferred; HTML is reduced to text. The reply then takes the normal path (`handleReply`: pre-checks → labeler → rules engine → outbox), deduplicated by the email's Message-ID.
  - Only the invitation's own creator address is accepted; anything else (e.g. the manager replying to `ESCALATION [INV-xxx]`) is logged as `inbound_ignored`, never acted on.
  - Reserved test domains (`example.com/.org/.net`, `.test`, `.invalid`) are never handed to Resend, even in live mode, so demo and eval data cannot bounce.
- **Consequences:** live mode needs the owner's domain verified in Resend (DNS) and a receiving address; evals keep running in sandbox (the clock can't be advanced in live mode).
