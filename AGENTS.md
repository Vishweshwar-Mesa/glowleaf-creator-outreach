Read docs/PROJECT_CONTEXT.md and all of CHANGELOG.md before touching anything, and update both on every change.

# Agent rules: Glowleaf Creator Outreach

## Non-negotiables
1. **The LLM labels, code decides.** Gemini only returns `{intent, fee, out_of_brief}`. Every action (confirm, counter, decline, escalate, remind) comes from the deterministic rules engine in `lib/engine/`. Never let model output pick an email or a fee directly.
2. **The LLM never sees `max_fee`.** Do not pass creator fees or brief rules into any prompt (guardrail G-b, tested).
3. **Every outbound email goes through `lib/email/outbox.ts`.** That module enforces the fee cap (G-a), the subject prefix, opt-out/closed checks (G-d), idempotency (G-f) and the daily ceiling (G-j). Never call Resend directly from anywhere else.
4. **Counters live in the DB** (`counter_count`, `clarification_count`, `reminder_count`, each capped at 1 by a CHECK constraint). Do not track them in memory (G-c).
5. **Public repo.** No secrets, keys or real personal data in any diff. Run `git diff --staged` before each commit. Sample data uses `@example.com` only.

## Workflow on every change
1. Make the change in a small step and add or adjust tests.
2. Run `npm run lint && npm run typecheck && npm test && npm run evals:local`.
3. Update `CHANGELOG.md` (what, why, how) and the "Session handoff" block in `docs/PROJECT_CONTEXT.md`.
4. If a guardrail changed, update `docs/GUARDRAILS.md`. If an architectural decision changed, add an ADR in `docs/decisions/`.
5. `git add`, `git diff --staged` (scan for secrets), commit with a clear message, `git push`.

## Map
- `lib/engine/` pure rules (no I/O). `lib/services/` orchestration. `lib/store/` persistence (memory + Supabase). `lib/labeler/` Gemini + offline heuristic. `lib/email/` templates and the outbox gate. `app/api/*` thin HTTP handlers.
- Evals: `evals/cases.ts` + `evals/run.ts` (run against the sandbox API).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
