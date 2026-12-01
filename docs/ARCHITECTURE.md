# Architecture

```
Manager ──upload──▶ /api/upload ──▶ parse + zod validate ──(incomplete)──▶ email manager, stop
                                         │ ok
                                         ▼
                              store invitations ──▶ outbox gate ──▶ invite emails
Creator ──reply──▶ /api/replies ──▶ deterministic pre-checks ──▶ Gemini label (zod) ──▶ rules engine ──▶ outbox gate
Scheduler ──▶ /api/tick ──▶ timers (reminder / no-response / hard stop) ──▶ summary to manager
```

## Layers
- `app/api/*`: thin route handlers (validate the request, call a service, return JSON).
- `lib/services/*`: orchestration (upload, replies, tick, summary, cost, corrections).
- `lib/engine/*`: **pure** decision functions; no I/O and no LLM. `decide(state, label)` → `{action, status, fee}`.
- `lib/labeler/*`: Gemini Flash (when `GEMINI_API_KEY` is set) or the offline heuristic labeler. Output is always zod-validated.
- `lib/email/*`: templates and `outbox.ts`, the single gate for every email (fee cap, prefix, opt-out, idempotency, ceiling). `EMAIL_MODE=sandbox` stores only; `live` sends via Resend, then stores.
- `lib/store/*`: `Store` interface with `MemoryStore` (local dev, CI, evals) and `SupabaseStore` (production). Production refuses to run without Supabase.

## Data model (Postgres)
`uploads`, `creators`, `invitations` (status, counters, offered/agreed fee, version), `emails` (outbox + inbound log, unique `idempotency_key`), `replies`, `ai_calls` (cost log), `corrections`, `suppressions`, `settings` (clock offset, kill flags), `events` (audit).

## Statuses
Open: `INVITED`, `COUNTERED`, `CLARIFYING`. Final: `CONFIRMED`, `DECLINED`, `NO_RESPONSE`, `ESCALATED`. A final invitation never gets another email.

## Timers
All measured from the last outbound email to the creator: reminder at `REMINDER_AFTER_MIN` (40) if no reminder yet; NO_RESPONSE `NO_RESPONSE_AFTER_MIN − REMINDER_AFTER_MIN` (40) after the reminder; hard stop at `HARD_STOP_MIN` (105) after upload closes everything still open as NO_RESPONSE and sends the summary (well within 2 h). The summary is also sent early if everything is final.

## Campaigns and creator bank (2026-12-02, ADR 0012)
- `creators` (bank, unique email) and `campaigns` (unique name); `invitations.campaign_id` + `creator_ref` link one creator to one campaign.
- Both entry points (Excel upload, "New campaign" from the bank) go through `processUpload`, so every guardrail applies the same way.
- Read models: `campaignSummaries` / `campaignDetail` (`lib/services/campaigns.ts`), `creatorBank` (`lib/services/creators.ts`), `overview` (`lib/services/overview.ts`, one poll for the Overview page).

## Live copy and Gmail (2026-12-02, ADR 0014)
- Same code deployed twice: graded (`EMAIL_MODE=sandbox`, schema `public`) and live (`EMAIL_MODE=live`, `EMAIL_PROVIDER=gmail`, schema `live`). No login on either.
- Google OAuth (code flow) connects the manager's Gmail once (Settings); the refresh token is encrypted in `settings`. `lib/google/oauth.ts`, `lib/google/gmail.ts`, `lib/services/gmail-connection.ts`.
- Sending: the outbox's `gmailSender` (one thread per invitation, linked to the creator's latest reply). Receiving: `/api/tick` (pg_cron, every minute) → `pollGmail` → `handleInbound` → the normal reply path.
- Summary: graded = the brief's lines; live = the same lines + per-invitation details (`lib/services/summary-report.ts`).
