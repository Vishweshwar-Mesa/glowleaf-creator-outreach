# Runbook

Debug order: recent changes → AI layer → database → hosting → external APIs.

| Symptom | Check | Fix |
|---|---|---|
| Upload rejected "incomplete file" | Response `errors[]` and the manager email list each problem | Fix the sheet/columns and re-upload (a changed file gets a new idempotency key) |
| Upload refused "daily limit" | `/api/status` → `today.invitations` | Split the campaign across days (Resend 100/day) |
| No reminders / summary | Is the scheduler calling `/api/tick`? `/api/status` → `clock` | Re-create the pg_cron job; call `/api/tick` manually with the secret |
| Many ESCALATED with reason `labeler_invalid` | Gemini errors / key / quota | Check `GEMINI_API_KEY`, the AI Studio quota and the `/cost` page |
| AI kill switch tripped | `/cost` → today spend ≥ kill | Root-cause the loop; the flag resets the next day (IST) or via `settings` row `ai_killed_on` |
| Automation halted (correction rate) | `/api/status` → `halted` | Review corrections, fix rules/labeler, then clear setting `automation_halted` |
| Supabase paused | Supabase dashboard | Restore the project; nothing is lost |
| Emails not arriving (live) | Resend dashboard logs; `emails.provider_id` | Verify the domain / sender; the test sender only delivers to the owner |

## Roll back
Vercel → Deployments → previous deployment → "Promote to production". Then `git revert` the bad commit and push so that the repo and the deployment match again.

## Data drift / owner
Owner: the campaign manager (per-invitation `manager_email`). Rules, exceptions and edge cases are documented in `docs/PROJECT_CONTEXT.md` and the ADRs.
