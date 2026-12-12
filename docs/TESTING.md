# Testing

How the build is tested, mapped to the usual types of software testing (as in Atlassian's "different types of software testing": unit, integration, functional, end-to-end, acceptance, performance, smoke).

| Type | What we run | Where | Result (2026-12-02) |
|---|---|---|---|
| Unit | Rules engine, parser (incl. unseen headers), labeler prechecks and heuristic, retry, pricing, feedback retrieval | `tests/*.test.ts` (Vitest) | 154 pass |
| Integration | Upload → invite → reply → decision → email on the in-memory store; Supabase in production; Gmail send/read with Google's servers faked | `tests/flow.test.ts`, `campaigns`, `inbound`, `seed`, `live`, `summary-report` tests | pass |
| Functional / acceptance | 65 eval cases: every brief rule with 5 test types (deep valid, deep invalid, boundary high, boundary low, garbage), the exact summary and escalation formats, grader-style inputs | `evals/cases.ts`, harness `evals/run.ts` | 65/65 local; 58/58 on the graded production app (before E59–E65) |
| End-to-end | The same evals over HTTP against the deployed app (Supabase + real routes + cron) | `BASE_URL=… TICK_SECRET=… npm run evals` | see CHANGELOG |
| Negotiation matrix | 30 realistic conversations: fee formats (₹, Rs, INR, k, lakh, Hinglish), haggling, one counter at max, lower asks, conditional yes, exclusivity, ad reuse, opt-outs, STOP, injection, emoji; global checks: no email above max, agreed ≤ max, ≤ 1 counter, ≤ 1 clarification | `evals/negotiation.ts` (`BASE_URL=… npx tsx evals/negotiation.ts`) | 30/30 local |
| Robustness (exceptions) | Bad JSON, arrays, unknown invites, malformed IDs, empty and text uploads: always 4xx with a message, never 5xx | eval E57 | pass |
| Smoke | Every page and `/api/*` returns 200 after each deploy; build hash = repo hash | `curl` checks in the release step | pass |
| Performance | One reply ≈ 1 model call (≤ 20 s timeout, offline fallback); 25 invitations/day by design | `lib/services/cost.ts` | n/a at this scale |
| Maker-checker | Gemini reviews the eval table against the brief | `npm run evals:review` | pending model quota |

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests and the local evals on every push.

## How graders' scripts can drive it
See `docs/API.md`. Minimal run: `POST /api/upload` (the .xlsx), then `POST /api/replies` per creator, then `GET /api/summary?upload_id=…&format=text`.

## Live link rerun with the real AI (2026-12-12, commit dd76a09)
| Type (Atlassian) | Result |
|---|---|
| Functional + end-to-end (65 evals) | 59/59 runnable pass; 6 sandbox-only skipped; 0 critical, 0 high failures |
| Negotiation matrix | 30/30 |
| Real AI labeler | GEMINI_API_KEY added to the live project. The first run (commit fc169e1) used Gemini for 19 replies and found one failure, E24 (a covered topic lost the creator's yes), now fixed. Then the free key's daily quota ran out (Gemini 429), and later replies fell back to the offline labeler as designed (ADR 0009) |

Test data removed afterwards; the real "Glow Serum Launch", 3 sample campaigns and the Gmail mock test kept.

## Live link run (2026-12-11, https://glowleaf-outreach-live.vercel.app, commit 5e878a9)
| Type (Atlassian) | Result |
|---|---|
| Smoke | 17 pages/APIs 200; bad JSON 400, unknown invite 404, empty upload 400, bad id 404, timer without secret 401 |
| Functional + end-to-end (58 evals) | 52/52 runnable pass; 6 sandbox-only skipped (they fast-forward the clock: reminder → no response, 2-hour summary, sandbox capacity numbers); 0 critical, 0 high failures |
| Negotiation matrix | 30/30 conversations as the brief requires |
| Acceptance, real Gmail | 2-creator campaign to "+" aliases of the manager's inbox: invites, confirm, please-confirm, confirm, summary (brief's exact lines) and negotiation details all sent through Gmail with message IDs |
| Performance | 250 concurrent requests (50 × 5 endpoints): 250 OK, 0 errors; pages p95 0.3 s; heavy APIs p95 ≈ 7 s under burst; single /api/status 0.7 s after removing test data |
| Script clients | python-requests, urllib, node fetch, axios, Go: all reach the API (no bot blocking) |

Test data created by the runs (132 invitations, emails, replies, uploads) was removed afterwards; real and sample campaigns were kept.
