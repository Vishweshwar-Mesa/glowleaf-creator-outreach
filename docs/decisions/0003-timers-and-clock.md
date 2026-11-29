# ADR 0003: Timers via /api/tick, a sandbox clock and a lazy tick
- **Status:** accepted (2026-11-29)
- **Decision:** Timers are evaluated on `/api/tick` (Bearer `TICK_SECRET`). In sandbox mode, `advance_minutes` adds to a persisted clock offset so graders can fast-forward time. Vercel Hobby cron is daily only, so the external scheduler is Supabase pg_cron (or GitHub Actions). `GET /api/status` and `POST /api/replies` also run due timers (lazy tick).
- **Hard stop:** at `HARD_STOP_MIN` (105) everything open → NO_RESPONSE, then the summary is sent, which leaves a 15-minute margin before the 2 h promise.
