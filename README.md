# Glowleaf Creator Outreach

Upload a creator roster (xlsx or JSON). Every creator gets an invitation email, replies are handled automatically within the approved fees, and each invitation ends in exactly one status: **CONFIRMED, DECLINED, NO_RESPONSE or ESCALATED**. The manager gets one "Creator outreach summary" within 2 hours.

- Gemini Flash (direct key, or via OpenRouter: 3.8 Flash → 3.6 Flash) only **labels** replies; a deterministic rules engine decides every action (see `docs/decisions/0001`).
- Next.js 16 on Vercel · Supabase Postgres · Resend · zod · Vitest · GitHub Actions.

**How to use it:** [docs/USER_GUIDE.md](docs/USER_GUIDE.md) (also at `/guide`). **API:** [docs/API.md](docs/API.md). **Testing:** [docs/TESTING.md](docs/TESTING.md). **Submission:** [docs/SUBMISSION.md](docs/SUBMISSION.md).

## Quick start (no keys needed)
```bash
npm install
npm run dev            # http://localhost:3000 (memory store, sandbox email, heuristic labeler)
npm test               # unit tests
npm run evals:local    # end-to-end evals against the local sandbox API
```

## Input format
Sheet **Creators**: `creator_id, name, email, niche, standard_fee, max_fee`.
Sheet **Invitations**: `invite_id, creator_id, campaign, deliverables, post_deadline, manager_email`.
Names match case-insensitively and extra columns are ignored. JSON uses `{ "Creators": [...], "Invitations": [...] }`. Sample: `evals/fixtures/sample.json`.

## API (no login; `/api/tick` needs `Authorization: Bearer $TICK_SECRET`)
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/upload` | multipart `file` (xlsx/json) or a JSON body. Optional `Idempotency-Key` header |
| GET | `/api/status` | invitations, statuses, counts, today's usage, flags |
| GET | `/api/outbox` | stored emails (`?invite_id=INV-001`, `?to=`) |
| POST | `/api/replies` | `{ invite_id?, subject?, from?, body, message_id? }` |
| POST | `/api/tick` | run timers; sandbox: `{ "advance_minutes": 45 }` |

Docs: `docs/ARCHITECTURE.md`, `docs/GUARDRAILS.md`, `docs/DEPLOYMENT.md`, `docs/RUNBOOK.md`, `docs/COST.md`.
