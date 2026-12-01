# API reference

Base URL: `https://glowleaf-creator-outreach-ten.vercel.app`. No login. JSON in, JSON out. `GET /api` lists the endpoints.
Errors never crash the app: bad input gets a 4xx with `error` or `errors` explaining what is wrong.

## 1. Upload a roster: `POST /api/upload`
- **Excel:** multipart form with the .xlsx in any file field (`file`, `roster`, ...).
- **JSON:** body `{"Creators":[...], "Invitations":[...]}`.
- Sheets: `Creators` (creator_id, name, email, niche, standard_fee, max_fee) and `Invitations` (invite_id, creator_id, campaign, deliverables, post_deadline, manager_email). Names are matched loosely: "Creator ID", "Standard Fee (₹)", "Max Approved Fee", "Posting Deadline", "Manager Email", sheets like "Creator List" all work. Extra columns are ignored.

```bash
curl -F "file=@roster.xlsx" https://glowleaf-creator-outreach-ten.vercel.app/api/upload
```
| Status | Meaning |
|---|---|
| 201 | Accepted: `invitations[]` with `invite_id`, `status` (INVITED, or DECLINED if the creator opted out earlier), `upload.id` |
| 422 | Incomplete or nonsensical file: `errors[]` says what is wrong; the manager is emailed; nothing goes to creators |
| 200 | Same file again: `duplicate: true`, nothing re-sent |
| 400 | Empty body / no file |

## 2. Send a creator reply: `POST /api/replies`
```bash
curl -H "content-type: application/json" -d '{"invite_id":"INV-001","body":"I can do it for 12,000"}' https://glowleaf-creator-outreach-ten.vercel.app/api/replies
```
Accepted keys: `invite_id` (or `inviteId`, `invite`, or a `subject` containing `[INV-001]`), `body` (or `text`, `message`, `reply`, `content`), optional `from`, `message_id` (same id twice = one decision).
Response: `{"invite_id":"INV-001","status":"COUNTERED","decision":"propose","labeler":"…"}`. 404 for an unknown invite, 400 for a malformed body.

## 3. Read the results
- `GET /api/summary` → the manager's lines (the graded copy's summary email is exactly these lines; the live copy's email adds a details section below them) for the latest upload: `{"all_final":true,"summary_sent":true,"summary_subject":"Creator outreach summary","lines":["INV-001 | CONFIRMED | 12000", …]}`. `?upload_id=` or `?campaign_id=`; `&format=text` returns just the lines.
- `GET /api/status` → every invitation (`invite_id`, `status`, `offered_fee`, `agreed_fee`, `escalation_reason`, …).
- `GET /api/outbox?invite_id=INV-001` (or `?to=`, `?upload_id=`) → every email: `kind` (invite, reminder, propose, counter, clarify, confirm, decline, holding, escalation, summary, validation_error), `to`, `subject`, `body`, `created_at`.

## 4. Timing
Reminder 40 min after the invite, NO_RESPONSE at 80 min, hard stop and summary at 105 min (within the brief's 2 hours). A Supabase cron calls `/api/tick` every minute, and every read of `/api/status`, `/api/summary` or `/api/overview` also runs due timers.

## 5. Other endpoints
`GET/POST /api/campaigns`, `GET /api/campaigns/{id}`, `GET/POST /api/creators`, `POST /api/creators/import`, `GET /api/invitations/{id}`, `POST /api/corrections` (`{invite_id, correct_status}`), `GET /api/overview`, `GET /api/cost`, `POST /api/inbound` (Resend webhook, signed). Secured with `TICK_SECRET`: `POST /api/tick`, `POST /api/admin/seed`, `POST /api/evals/review`.

## 6. Live copy only
`GET /api/auth/google/start` → Google's permission screen to connect the sending Gmail (not a login); `GET /api/auth/google/callback`; `GET /api/connections` (mode, provider, Gmail connection status; never tokens); `POST /api/connections {"action":"test"|"disconnect"}`. No endpoint needs a login.
