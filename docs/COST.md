# Cost

## Model
`gemini-3.8-flash` via the Gemini API (Google AI Studio key). Prices per 1M tokens (source: ai.google.dev pricing page, checked 2026-11-29):

| Period | Input | Output |
|---|---|---|
| until 2026-12-31 (introductory) | $0.75 | $3.75 |
| from 2027-01-01 | $1.50 | $7.50 |

Conversion assumption: **₹88 per USD** (constant `USD_TO_INR` in `lib/services/cost.ts`; update if it drifts).

## Via OpenRouter (`OPENROUTER_API_KEY`, ADR 0006)
`google/gemini-3.8-flash` ($0.825 in / $4.125 out per 1M, including OpenRouter's fee), falling back to `google/gemini-3.6-flash` ($0.75 / $3.75). Source: openrouter.ai/api/v1/models, checked 2026-12-01. The per-call cost OpenRouter reports (`usage.cost`) is what gets logged.

## Per-reply estimate
About 400 input + 60 output tokens per label → at 2027 prices ≈ $0.00105 ≈ ₹0.09. A 15-creator campaign with about 2 replies each ≈ ₹3. Four campaigns a month ≈ ₹12/month.

## Thresholds
- `DAILY_COST_ALERT_INR` (default 1000): one alert email per day to the manager(s) of today's uploads.
- `DAILY_COST_KILL_INR` (default 10000): no more AI calls today; replies are ESCALATED to the manager instead; the manager is told once.

These thresholds are far above expected spend by design, so tripping them means a loop or abuse, not normal use.

## Rented services (free tiers)
| Service | Free tier limit that matters | Mitigation |
|---|---|---|
| Vercel Hobby | Cron only daily | Scheduler = Supabase pg_cron or GitHub Actions + lazy tick |
| Supabase Free | 500 MB DB; pauses after 7 days idle | Tiny rows; the RUNBOOK covers un-pausing |
| Resend Free | 100 emails/day, 3,000/month | G-j: warn > 20 invitations/day, refuse > 25 |
| Gemini API | Free tier rate limits | Retry 1s/2s/4s, then escalate (G-h) |
