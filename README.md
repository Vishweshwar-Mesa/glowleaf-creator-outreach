# Glowleaf Creator Outreach

Upload a creator roster (xlsx or JSON). Every creator gets an invitation email, replies are handled automatically within the approved fees, and each invitation ends in exactly one status: **CONFIRMED, DECLINED, NO_RESPONSE or ESCALATED**. The manager gets one "Creator outreach summary" within 2 hours.

- Gemini 3.8 → 3.6 Flash (Vercel AI Gateway, direct key or OpenRouter; offline rules if none answers) only **labels** replies; a deterministic rules engine decides every action (`docs/decisions/0001`).
- Multiple campaigns, a creator bank, an overview dashboard, a negotiation pipeline per campaign, and a feedback loop from manager corrections.
- Next.js 16 on Vercel · Supabase Postgres · Gmail via Google OAuth (live) or Resend · zod · GSAP · Vitest · GitHub Actions.

## Two links, one codebase
| | Link | Email | Data |
|---|---|---|---|
| **Graded sandbox** | https://glowleaf-creator-outreach-ten.vercel.app | Sandbox: stored and shown, never sent | Sample data (badged SAMPLE) and test runs |
| **Live (submitted link)** | https://glowleaf-outreach-live.vercel.app | Real: sent from the manager's Gmail (Google OAuth), replies read every minute | Real campaigns only |

Neither needs a login. Same GitHub commit on both (`/api/status` → `commit`).

**Demo video (54 s, voiceover + subtitles):** [docs/demo/glowleaf-demo.mp4](docs/demo/glowleaf-demo.mp4) · [subtitles](docs/demo/glowleaf-demo.srt) · [Google Drive](https://drive.google.com/file/d/1KEdwpOpNeF1r_7qcKFHSbmpIqjwBbmv5/view)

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
| POST | `/api/upload` | multipart file in any field (xlsx/json) or a JSON body. Optional `Idempotency-Key` header |
| GET | `/api/status` | invitations, statuses, counts, today's usage, flags |
| GET | `/api/outbox` | stored emails (`?invite_id=INV-001`, `?to=`) |
| POST | `/api/replies` | `{ invite_id?, subject?, from?, body, message_id? }` |
| GET | `/api/summary` | the manager's lines `INV-001 \| CONFIRMED \| 12000` (`?upload_id=`, `&format=text`) |
| POST | `/api/tick` | run timers; sandbox: `{ "advance_minutes": 45 }` |

Full reference: `docs/API.md` (campaigns, creators, overview, cost, Gmail connection).

Docs: `docs/ARCHITECTURE.md`, `docs/GUARDRAILS.md`, `docs/DEPLOYMENT.md`, `docs/RUNBOOK.md`, `docs/COST.md`, `docs/decisions/` (ADRs 0001-0014).

Tests: 145 unit/integration tests and 58 end-to-end evals (`docs/TESTING.md`).
