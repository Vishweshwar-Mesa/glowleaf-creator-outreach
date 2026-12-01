# Project context: Glowleaf Creator Outreach

> Read this file and all of `CHANGELOG.md` before touching anything. Update both on every change.

## Session handoff
- **Current state:** see the latest entry in `CHANGELOG.md`; this block is updated in the same commit.
- **Last change:** UI redesign (botanical theme, negotiation pipeline board with GSAP Flip, campaign hero, live activity) on top of: offline labeler fallback + route cooldown (ADR 0009), DEMO data, deal only on a clear yes (ADR 0007), AI Gateway route (ADR 0008), pg_cron tick live (2026-12-02).
- **Next step:** ✅ pg_cron tick every minute (job `glowleaf-tick`, verified 200). Gemini free key is rate-limited (pace evals with EVAL_REPLY_PAUSE_MS=8000); AI Gateway needs a card on the Vercel account; UI redesign with GSAP (requested); owner still to set `RESEND_FROM` and share the Mesa Excel template.
- **Deploy facts:** Vercel team `vishu-mesa`, project `glowleaf-creator-outreach`. The local `.env.local` (gitignored) holds TICK_SECRET for evals. Deployment protection covers per-deployment URLs; the production alias is public.
- **Demo data:** `BASE_URL=https://glowleaf-creator-outreach-ten.vercel.app npx tsx scripts/load-demo.ts` (uploads `public/demo-roster.xlsx`, plays replies 8 s apart).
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

## Pre-build pack (Mesa Part A)

### A0. Automation brief
- **Pain:** about 9 days to lock a campaign; about 1 in 4 deals closes above the approved rate. Roughly 4 campaigns a month × 12-15 micro-creators.
- **User:** Glowleaf's influencer/campaign manager (the owner of each upload).
- **Outcome:** every invitation reaches a final status (CONFIRMED / DECLINED / NO_RESPONSE / ESCALATED) within 2 hours of upload, with 0 deals above `max_fee`.
- **Journey today:** (1) manager builds the roster; (2) emails each creator by hand; (3) waits for replies; (4) haggles one by one; (5) concedes above the rate to close; (6) chases silent creators; (7) after about 9 days still lacks a full picture, so the campaign slips and the budget overruns.
- **So what:** a slipped launch delays revenue, and above-rate deals cut campaign margin directly.

### A1. The 9 checks
| # | Check | Group | Question | Evidence | Yes/No |
|---|---|---|---|---|---|
| 01 | Problem real | Kill | Documented ongoing pain? | 9 days per campaign, 1 in 4 deals over rate | Yes |
| 02 | Workflow repeated | Kill | Recurs regularly? | About 4 campaigns a month × 12-15 creators | Yes |
| 03 | Input available | Kill | Inputs exist now? | Mesa Excel template (Creators + Invitations sheets) | Yes |
| 04 | Output valuable | Sizing | Someone acts on it? | Manager uses the summary to lock the campaign | Yes |
| 05 | Impact measurable | Sizing | Baseline and target? | 9 days → under 2 h; 25% over-rate → 0% | Yes |
| 06 | Failure risk OK | Boundary | Cost of a wrong output? | An over-rate deal or wrong commitment costs money; capped in code, and out-of-brief asks escalate | Yes (code-bounded) |
| 07 | Judgment protected | Boundary | Human before consequential steps? | Fees are pre-approved by the manager; anything outside the brief goes to the manager | Yes |
| 08 | ROI worth it | Sizing | Benefit > cost? | Gemini cost is paise per reply; free tiers elsewhere | Yes |
| 09 | Owner clear | Boundary | One accountable person? | `manager_email` per invitation | Yes |

**The cut:** the client wants deals closed without the manager, but exclusivity, ad-reuse or anything outside the brief cannot be decided by the system. Instead it escalates to the manager with a separate email and neither agrees nor refuses.

### A2. Pre-build steps
1. **Outcome:** campaigns locked the same day at or below the approved rates (rupees saved = over-rate premium avoided).
2. **Baseline:** 9 days to lock; 25% of deals above the approved rate. No per-deal history is available (not in the case).
3. **Workflow redesign:** the upload replaces manual emailing. AI only labels replies. Fee decisions, reminders and closures are code. The manager handles escalations and corrections only. **Capability ceiling:** Resend free tier is 100 emails/day, about 4-5 per creator, so warn above 20 invitations/day and refuse above 25.
4. **Measurement:** primary metric is hours from upload to all-final and the share of deals above max (target 0). Lag: same day. Early warnings: escalation rate, correction rate, AI spend/day.
5. **Kill criteria:** early: manager correction rate > 20% halts automation (G-k). Lagging: AI spend ≥ ₹10,000/day stops AI calls (G-i). Action: halt, root-cause, fix, redeploy.

### A3. Components map
| Actor | Trigger | Input | Context | Processing | AI | Output |
|---|---|---|---|---|---|---|
| Manager | Uploads xlsx/JSON | `/api/upload` parses and zod-validates; blocks on incomplete file | Creator fees, daily caps, suppression list | Rules engine creates invitations; outbox gate | – | Invitation emails; validation-failure email |
| Creator | Replies by email | `/api/replies` (subject `[INV-xxx]`) | Invitation state + counters in Postgres | Deterministic pre-checks (opt-out, exclusivity/ad-reuse) → rules engine | Gemini Flash labels intent/fee/out-of-brief (never sees max_fee) | Confirm / counter / clarify / decline / holding email |
| Scheduler | `/api/tick` (cron + lazy) | Clock (sandbox offset) | Timers 40/80/105 min | Reminder → NO_RESPONSE → hard stop | – | Reminder; summary email to manager |
| Manager (gate) | Escalation / summary email | Dashboard | Emails per invitation | Correction recorded | – | Human decision; correction-rate kill switch |

Clean list to copy by hand: Upload (trigger) → Parse + validate (input) → Fees/limits/suppression (context) → Rules engine + outbox gate (processing) → Gemini label only (AI) → Emails + summary (output) → **Manager gate** (escalations, corrections; dashed).

## UI notes
- Status colours: CONFIRMED green, DECLINED red, NO_RESPONSE grey, ESCALATED amber, open states blue. Always a dot plus a text label.
- Theme: `components/theme-provider.tsx` (system default) and `components/theme-toggle.tsx` (stored in localStorage `glowleaf-theme`).
- Look: "botanical serum" tokens in `app/globals.css` (cream / leaf green / amber; dark green-black), Fraunces for display type (`font-display`). Motion: GSAP 3.15 via `components/motion.ts`; the pipeline board uses Flip (`usePoll(..., beforeData)` records positions before each poll renders). Everything respects `prefers-reduced-motion`.
- Headless screenshots: pass `--force-prefers-reduced-motion`, because GSAP lag-smoothing stalls under Chrome's virtual time.
- Checked visually in light and dark with headless Chrome (desktop, plus 500 px: board lanes scroll sideways inside the page).

## Key rules (from the brief; enforced in code)
Standard fee first; ask ≤ max → "we can do Rs X, please confirm", CONFIRMED only on a clear yes (a clear yes naming a fee ≤ max confirms at once); ask > max → one counter at max, never beyond; still above → polite no (DECLINED). A deal needs a clear yes to a specific fee. Exclusivity/ad-reuse not mentioned in the deliverables → ESCALATED + "ESCALATION [INV-xxx]" email to the manager. Unclear → ask once, then DECLINED. No reply → one reminder, then NO_RESPONSE. Opt-out → DECLINED immediately, never emailed again. Creator subjects start with `[INV-xxx]`. One "Creator outreach summary" within 2 h. An incomplete file sends nothing to creators.
