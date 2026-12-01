# ADR 0013: Ready for automated grading: tolerant inputs, daily cap only where it saves quota
- **Status:** accepted (2026-12-02)
- **Context:** Mesa grades with a script we haven't seen ("one example and the input format in advance"): case tests must run end to end, outputs must match the brief's format, invalid input must give the right error and never crash.
- **Decision:**
  - **Inputs:** roster sheets and headers are matched by aliases ("Creator ID", "Standard Fee (₹)", "Max Approved Fee", "Posting Deadline", "Manager Email", sheet names containing "creator"/"invit"); any multipart file field; replies accept `body|text|message|reply|content` and `invite_id|inviteId|invite|subject`.
  - **Errors:** malformed IDs → 404 (not a database 500); non-object reply bodies → 400 with an example.
  - **Outputs:** `GET /api/summary` returns the brief's lines; `GET /api` lists endpoints; `docs/API.md`.
  - **Daily cap (amends G-j):** the 20/25 limits exist to protect Resend's 100 emails/day. They now count only invitations that will really be emailed (not SAMPLE data; in live mode not reserved test domains). Above 25 is **refused in live mode only**; in sandbox (nothing is sent) it warns. Otherwise a grader's batch of test rosters could be refused on a day the brief says nothing about.
  - **Clock:** the sample seed leaves the app clock at real time (offset 0), so timestamps match the grader's clock.
- **Consequences:** evals E48 (sandbox warns), E55-E58 added; a live-mode refusal test stays in `tests/flow.test.ts`.
