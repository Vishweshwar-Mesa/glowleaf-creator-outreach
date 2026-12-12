# Build submission checklist (Mesa mid-term, 100 marks)

| Item | Marks | Link / evidence | Status |
|---|---|---|---|
| A. Link opens | 10 | **Submitted:** https://glowleaf-outreach-live.vercel.app (no login; real Gmail). Sandbox twin: https://glowleaf-creator-outreach-ten.vercel.app | ✅ 200 on every page |
| B. Case tests pass | 20 | `docs/API.md`: upload .xlsx/JSON, replies, summary; tolerant of other field names and headers | ✅ 58/58 evals (graded production) |
| C. Output as expected | 15 | `GET /api/summary` lines `INV-001 \| CONFIRMED \| 12000`; `ESCALATION [INV-xxx]`; `Creator outreach summary` | ✅ |
| D. Exceptions as expected | 15 | Incomplete file → 422 + manager told, nothing sent; bad input → 4xx, never 5xx | ✅ E15-E18, E44-E47, E57 |
| E. Demo video | 20 | https://drive.google.com/file/d/1KEdwpOpNeF1r_7qcKFHSbmpIqjwBbmv5/view (public) · in the repo: `docs/demo/glowleaf-demo.mp4` (54 s, 2.1 MB, voiceover + subtitles) and `glowleaf-demo.srt` | ✅ |
| F. GitHub repository | 10 | https://github.com/Vishweshwar-Mesa/glowleaf-creator-outreach (public) | ✅ |
| G. Vercel deployment | 10 | https://glowleaf-creator-outreach-ten.vercel.app; `/api/status` → `commit` equals the repo's HEAD | ✅ |

**Submitted link: https://glowleaf-outreach-live.vercel.app.** It runs the same commit as the repo and the sandbox twin, sends real email from the manager's Gmail (test addresses on example.com/.test are stored, never sent), and allows 100 invitations / 500 emails a day. Its summary email starts with the brief's exact lines. Per-deployment URLs (`…-<hash>-vishu-mesa.vercel.app`) redirect to a Vercel login: never submit those. Per-deployment URLs (`…-<hash>-vishu-mesa.vercel.app`) redirect to a Vercel login and would score 0, unless Deployment Protection is turned off.

## Before submitting
1. `curl https://glowleaf-creator-outreach-ten.vercel.app/api/status` → `commit` equals `git rev-parse HEAD` and `origin/main`.
2. Demo video link set to "Anyone with the link can view" (open it in a private window).
3. Repo public; README links the guide, API and testing docs.

## Demo video script (about 4 minutes, your own voice)
1. **The problem (20 s):** Glowleaf takes 9 days to lock a campaign and 1 deal in 4 closes above the approved rate. This app closes deals in a day without ever going above the max.
2. **Overview (30 s):** campaigns at a glance, decisions waiting, committed fees under the approved max. Mention the SAMPLE badge.
3. **Upload (40 s):** Campaigns → Upload roster with the template. Then upload a broken file (e.g. an invitation for an unknown creator): 422, the manager is told, no creator is emailed.
4. **Negotiation (70 s):** open the campaign, click a card, use "Simulate a creator reply":
   - "Can you do 13,000?" → please-confirm email, then "Yes" → Confirmed.
   - "I need 30,000" → one counter at the max; "Still 25,000" → polite no.
   - "Do you need exclusivity?" → Needs your decision + the `ESCALATION [INV-xxx]` email.
   - "Please stop emailing me" → Declined, never emailed again.
5. **Summary (30 s):** the "Creator outreach summary" email with `INV-001 | CONFIRMED | 12000` lines; reminders and no-response run on a 1-minute timer.
6. **Why it's safe (40 s):** the AI only labels replies and never sees fees; code decides; the outbox blocks any email naming a fee above max; corrections teach the labeler and halt automation above 20 %.
7. **Engineering (20 s):** 65 automated evals, GitHub → Vercel, same commit live.
