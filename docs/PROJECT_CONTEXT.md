# Project context: Glowleaf Creator Outreach

> Read this file and all of `CHANGELOG.md` before touching anything. Update both on every change.

## Session handoff
- **Current state:** see the latest entry in `CHANGELOG.md`; this block is updated in the same commit.
- **Last change:** Gemini maker-checker review applied: eval labels fixed, evals E59–E65 added, auto-replies ignored and conditional yes clarified (G-n), covered-topic fix for the real Gemini labeler; GEMINI_API_KEY added to the live project (2026-12-12). Live rerun on dd76a09: evals 59/59 runnable, negotiation 30/30; the free Gemini key ran out of daily quota after 19 replies, then the offline labeler took over.
- **Next step (owner):** submit the form (graded link, repo, Drive video link; see docs/SUBMISSION.md). Optional: remove GOOGLE_CLIENT_ID/SECRET from the graded Vercel project; send a fresh live test roster to check the spam fixes; re-record the voiceover in your own voice (rubric).
- **Two copies:** graded `glowleaf-creator-outreach` (sandbox, open, schema public) and live `glowleaf-outreach-live` (Gmail, no login, schema live). LIVE_TICK_SECRET is in `.env.local`.
- **Deploy facts:** Vercel team `vishu-mesa`, project `glowleaf-creator-outreach`. The local `.env.local` (gitignored) holds TICK_SECRET for evals. Deployment protection covers per-deployment URLs; the production alias is public.
- **Sample data:** `POST /api/admin/seed` (Bearer TICK_SECRET) loads the SAMPLE creator bank (24 fictional creators, @example.com) and 3 campaigns into an empty database (`lib/services/seed.ts`).
- **How to run (local, no keys needed):**
  ```bash
  npm install
  npm run dev                       # http://localhost:3000, memory store, sandbox email, heuristic labeler
  npm test                          # unit tests (vitest)
  npm run evals:local               # builds, starts the app on :3100 and runs evals/ against the sandbox API
  BASE_URL=https://<deployment> TICK_SECRET=... npm run evals   # evals against a deployed sandbox
  ```
- **Env var names** (values live in Vercel / `.env.local`, never in git): `AI_GATEWAY_API_KEY` (optional on Vercel, ADR 0008), `GEMINI_API_KEY`, `OPENROUTER_API_KEY` (ADR 0006), `RESEND_API_KEY`, `RESEND_FROM`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TICK_SECRET`, `EMAIL_MODE` (`sandbox`|`live`), `REMINDER_AFTER_MIN` (40), `NO_RESPONSE_AFTER_MIN` (80), `HARD_STOP_MIN` (105), `DAILY_COST_ALERT_INR` (1000), `DAILY_COST_KILL_INR` (10000).
- **Accounts:** GitHub `Vishweshwar-Mesa`, Vercel `vishweshwar-mesa`. Supabase: `glowleaf-outreach` (Vercel Marketplace integration, team vishu-mesa). Still to gather: Resend key + sender, OpenRouter (or Gemini) key, a creator test inbox, the manager inbox.

## Pre-build pack (Mesa Part A), audited against the build on 2026-12-02
Source of rules: Mihir's playbook snapshot dated 13 Nov 2026 (the live playbook doc was not reachable from the build session). Evidence comes only from the Mesa brief PDF and the owner's answers.

### A0. Automation brief
- **Pain:** about 9 days to lock a campaign; about 1 in 4 deals closes above the approved rate. About 4 campaigns a month × 12-15 micro-creators. The launch window is often gone by the time deals lock.
- **User:** Glowleaf's brand manager (the `manager_email` on each invitation).
- **Outcome:** every invitation reaches one final status (CONFIRMED / DECLINED / NO_RESPONSE / ESCALATED) within 2 hours of upload, with 0 deals above `max_fee`, and the manager hears back once.
- **Journey today:** (1) manager builds the roster; (2) emails each creator by hand; (3) reads replies; (4) negotiates fees one by one; (5) concedes above the rate to close; (6) chases silent creators; (7) about 9 days later still has no full picture, so the launch window slips.
- **So what:** a slipped launch delays revenue; over-rate deals cut campaign margin directly (1 in 4 deals). Output metric: hours from upload to all-final, and share of deals above max, not "emails sent".

### A1. The 9 checks
| # | Check | Group | Question | Evidence (brief) | Yes/No |
|---|---|---|---|---|---|
| 01 | Problem real | Kill | Documented ongoing pain? | "about nine days to lock a campaign"; "one deal in four closes above the rate" | Yes |
| 02 | Workflow repeated | Kill | Recurs regularly? | "about four influencer campaigns a month", 12-15 creators each | Yes |
| 03 | Input available | Kill | Inputs exist now? | Excel roster, template provided (Creators + Invitations sheets); creators reachable by email | Yes |
| 04 | Output valuable | Sizing | Someone acts on it? | Owner wants deals closed in a day; manager acts on escalations and the summary | Yes |
| 05 | Impact measurable | Sizing | Baseline and target? | 9 days → within 2 h; 25% over rate → 0% | Yes |
| 06 | Failure risk OK | Boundary | Cost of a wrong output? | A wrong "confirmed" commits money. Bounded in code: fee cap in engine + outbox, deal only on a clear yes, out-of-brief asks escalate | Yes (code-bounded) |
| 07 | Judgment protected | Boundary | Human before consequential steps? | Fees are pre-approved by the manager in the roster; exclusivity / ad reuse not in the brief go to her ("That is the manager's call") | Yes, with the Cut |
| 08 | ROI worth it | Sizing | Benefit > cost? | Gemini Flash ≈ ₹0.05 per reply; free tiers for Vercel, Supabase, Resend; one avoided over-rate deal outweighs a month of running cost | Yes |
| 09 | Owner clear | Boundary | One accountable person? | The brand manager named on each invitation | Yes |

**The Cut:** the owner wants deals closed without the manager, but the system may not agree to or refuse exclusivity or ad-reuse that the brief doesn't mention, may not go above max, and may not treat a fee ask as a deal. Build instead: escalate those to the manager (separate `ESCALATION [INV-xxx]` email, holding note to the creator), cap fees in code, and confirm only on a clear yes.

### A2. Pre-build steps
1. **Outcome:** campaigns locked the same day at or below approved rates (rupees: the over-rate premium avoided on 1 in 4 deals).
2. **Baseline:** 9 days to lock; 25% of deals above the approved rate. Per-deal fee history: not in the case.
3. **Workflow redesign:** the upload replaces manual emailing; the LLM only labels replies; fees, proposals, counters, reminders and closures are code; the manager handles escalations and corrections only. Upstream: the roster must be complete (else nothing is sent). Downstream: one summary email. **Capability ceiling:** about 4-5 emails per creator; with Resend's free 100/day that means warn above 20 invitations/day and refuse above 25 in live mode (G-j, ADR 0013); Gmail on Workspace allows ~2,000/day, so the cap can be raised for the Gmail live copy.
4. **Measurement:** primary: minutes from upload to all-final, and share of deals above max (target 0). Lag: same day. Early warnings: escalation rate, correction rate, labeler fallback events, AI spend/day.
5. **Kill criteria:** early: manager correction rate > 20% (≥ 5 decisions, 30 days) halts automation (G-k). Lagging: AI spend ≥ ₹10,000/day stops AI calls (G-i). Action: halt → root-cause → fix → redeploy (RUNBOOK).

### A3. Components map (matches the deployed code)
| Actor | Trigger | Input | Context | Processing | AI | Output |
|---|---|---|---|---|---|---|
| Brand manager | Uploads Excel roster, or New campaign from the creator bank (live: connects Gmail once via Google OAuth) | `/api/upload` or `/api/campaigns` (same `processUpload`): parse + zod validate; incomplete file blocks all sends | Creator bank (fees standard/max), campaigns, daily caps, suppression list | Create invitations; outbox gate (fee cap, `[INV]` subject, idempotency, ceiling) | – | Invite emails; or "upload rejected" email to manager |
| Creator | Replies to the email | Live: Gmail inbox read every minute (OAuth, read-only) or Resend webhook `/api/inbound`; graded: `/api/replies`; `[INV-xxx]` in subject; creator's own address only | Invitation row = state object (status, offered fee, counters ≤ 1), deliverables | Deterministic pre-checks (opt-out, exclusivity / ad reuse not in deliverables) → rules engine decides | Gemini 3.8 Flash → 3.6 Flash labels intent + fee only (never sees fees or rules); route chain AI Gateway → Gemini → OpenRouter; offline rules if none answers | Confirm / "please confirm" / counter at max / clarify / polite no / holding note |
| Scheduler | Supabase pg_cron every minute → `/api/tick` on both copies (plus lazy tick) | Clock | Timers 40 / 80 / 105 min | Reminder → NO_RESPONSE → hard stop; live: poll Gmail | – | Reminder; one "Creator outreach summary" (live adds per-invitation details) |
| **Manager gate (dashed)** | `ESCALATION [INV-xxx]` email, summary, dashboard | Dashboard sheet | Full email thread | Correction recorded → correction rate; corrected reply stored as an example | – | Her decision; feeds the labeler (feedback loop); halt if corrections > 20% |

Copy-by-hand list: Manager uploads roster or picks creators from the bank (Trigger) → Parse + validate, block if incomplete (Input) → Fees, caps, opt-outs, invitation state (Context) → Pre-checks + rules engine + outbox gate (Processing) → Gemini Flash labels reply only (AI) → Creator emails + one summary (Output) → **Manager gate, dashed**: escalations, corrections. Scheduler row: pg_cron every minute → reminder → no response → summary.

### A4. First prompt (one line)
"Build Glowleaf Creator Outreach: a Next.js app on Vercel + Supabase where the brand manager uploads an Excel roster, the system emails each creator the standard fee via one outbox gate, Gemini Flash only labels replies (never sees fees) while a code rules engine confirms, proposes, counters once at max, clarifies once, reminds once and escalates exclusivity/ad-reuse, ending every invitation in one status with one summary within 2 h; light/dark dashboard; cap at 25 invitations/day (Resend 100/day)." Keys gathered: Gemini (or OpenRouter / AI Gateway), Resend key + sender, Supabase (Vercel Marketplace), TICK_SECRET.

### A5. Deploy gate: evals
`evals/cases.ts` (Input / Expected / Assertion / Severity, plus rule and test type in `CASE_META`): 65 cases. Last runs: local 65/65 (2026-12-12); graded production 58/58 on Supabase (2026-12-02, before E59–E65). Harness: `evals/run.ts` → report card + `report.json`; CI runs it on every push.

## Part B (guardrails and the rest), audited 2026-12-02
- **B1 Guardrails:** G-a … G-k in `docs/GUARDRAILS.md`. Silent failures made loud: incomplete file → manager email, nothing sent; model failure → logged `ai_call_failed` + fallback event, dashboard shows the labeler per reply; send failure → escalate. No good answer → never guess a deal: unclear → ask once → no. Rule conflicts: the brief's "every subject starts with [INV]" vs exact `ESCALATION [INV-004]` / `Creator outreach summary` subjects, resolved in ADR 0004. External variables: Resend, Gemini, clock (sandbox offset), with overrides (EMAIL_MODE, route chain, `clear_halt`). Friction: no bulk approve; each escalation is its own email and sheet. Owner: the brand manager.
- **B2 Feedback loop:** Act = decision + email; Signal = manager correction (wrong final status); Capture = `corrections` (from/correct status, note); Store = linked to the invitation and reply; Retrieve = keyword (top 3 similar corrected replies); Apply = injected as examples before each model call, or used offline when nearly identical (ADR 0010); dashboard card shows each step. Numbers: correction rate (halt > 20%), escalation rate, fallback count.
- **B3 Evals:** see A5. Hard assertions for every rule, soft rubric for email tone (E52). 65 cases; each rule has valid, invalid, boundary and/or garbage types (enforced by `tests/evals-meta.test.ts`). Maker-checker: Gemini reviews the table against the brief (`npm run evals:review` → `evals/REVIEW.md`).
- **B4 Agents:** deliberately a pipeline, not an agent: one LLM call per reply that only labels; the invitation row is the state object (status ∈ 7 values, counters ∈ {0,1}, DB CHECK) and the decision gate; retries capped (1 + 3, permanent errors stop, routes cool down). No framework needed.
- **B5 Cost and scale:** `ai_calls` logs tokens and ₹ per call; ≈ ₹0.05 per reply; alert ₹1,000/day, kill ₹10,000/day; free-tier limits: Resend 100/day (G-j), Gemini free quota (hit on 2026-12-02 → fallback), Supabase free (pg_cron keeps it active).
- **B6 Scraping:** not relevant (all data comes from the roster and replies).
- **B7 After launch:** owner = brand manager; rules and edge cases in this file + ADRs; revert = promote previous Vercel deployment, then `git revert` (RUNBOOK); debug order per playbook (recent changes → AI layer → DB → hosting → external APIs).
- **B8 Delivery:** two links (graded sandbox, live Gmail), no login on either; label = automation with sending (an agent in Mihir's sense: it sends emails), but decisions are code. Write access to Gmail by Google OAuth (send + read-only), as the course rule says; Resend remains an alternative. V1 on Vercel; repo public. Viva: why the LLM only labels, why the cap is checked twice, why a fee ask isn't a deal, why exclusivity in the deliverables isn't escalated, why fallback instead of escalate-all.

### Open items
1. Run the Gemini maker-checker review once a model route has quota, and triage `evals/REVIEW.md`.
2. Real email: owner's domain verified in Resend, receiving + webhook, env vars, `EMAIL_MODE=live` (DEPLOYMENT §7).
3. A working paid model route (Gemini billing or a card on Vercel AI Gateway); Mesa's Excel template to test the parser.

## UI notes
- Status colours: CONFIRMED green, DECLINED red, NO_RESPONSE grey, ESCALATED amber, open states blue. Always a dot plus a text label.
- Theme: `components/theme-provider.tsx` (system default) and `components/theme-toggle.tsx` (stored in localStorage `glowleaf-theme`).
- Look: "botanical serum" tokens in `app/globals.css` (cream / leaf green / amber; dark green-black), Fraunces for display type (`font-display`). Motion: GSAP 3.15 via `components/motion.ts`; the pipeline board uses Flip (`usePoll(..., beforeData)` records positions before each poll renders). Everything respects `prefers-reduced-motion`.
- Headless screenshots: pass `--force-prefers-reduced-motion`, because GSAP lag-smoothing stalls under Chrome's virtual time.
- Checked visually in light and dark with headless Chrome (desktop, plus 500 px: board lanes scroll sideways inside the page).

## Key rules (from the brief; enforced in code)
Standard fee first; ask ≤ max → "we can do Rs X, please confirm", CONFIRMED only on a clear yes (a clear yes naming a fee ≤ max confirms at once); ask > max → one counter at max, never beyond; still above → polite no (DECLINED). A deal needs a clear yes to a specific fee. Exclusivity/ad-reuse not mentioned in the deliverables → ESCALATED + "ESCALATION [INV-xxx]" email to the manager. Unclear → ask once, then DECLINED. No reply → one reminder, then NO_RESPONSE. Opt-out → DECLINED immediately, never emailed again. Creator subjects start with `[INV-xxx]` (one thread subject per invitation). One "Creator outreach summary" within 2 h. An incomplete file sends nothing to creators.
