# ADR 0004: Email subject conventions
- **Status:** accepted (2026-11-29)
- **Decision:** Every email about an invitation that goes to a creator starts with `[INV-xxx]`. Manager emails follow the brief's own formats: escalations have the subject exactly `ESCALATION [INV-xxx]` (changed 2026-12-02 to match the brief verbatim; the reason, the creator's message and the offer state are in the body), and the summary subject is exactly `Creator outreach summary`. File-validation and cost alerts start with `Creator outreach:` (no invitation exists for them).
- **Summary body:** one line per invitation, `INV-001 | CONFIRMED | 12000`, with `-` when there is no fee.
