# ADR 0004: Email subject conventions
- **Status:** accepted (2026-11-29)
- **Decision:** Every email about an invitation that goes to a creator starts with `[INV-xxx]`. Manager emails follow the brief's own formats: escalations have the subject exactly `ESCALATION [INV-xxx]` (changed 2026-12-02 to match the brief verbatim; the reason, the creator's message and the offer state are in the body), and the summary subject is exactly `Creator outreach summary`. File-validation and cost alerts start with `Creator outreach:` (no invitation exists for them).
- **Summary body:** one line per invitation, `INV-001 | CONFIRMED | 12000`, with `-` when there is no fee.

## Amendment (2026-12-02): one thread per invitation
Every email to a creator now uses the same subject, `[INV-xxx] <campaign> collaboration`, so the whole negotiation is a single email thread for the creator and the manager. It still starts with the invite ID (the brief's rule). The first line of each body says what happened ("Confirmed!", "Our best offer: Rs …", "We can do Rs …"). In live Gmail mode each email is also linked to the creator's latest reply (In-Reply-To/References). Why: separate subjects per step looked like separate cold emails and landed in spam; replies inside a conversation the creator joined are trusted. Manager subjects are unchanged: exactly `ESCALATION [INV-xxx]` and `Creator outreach summary`.
