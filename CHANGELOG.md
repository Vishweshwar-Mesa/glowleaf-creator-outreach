# Changelog

All changes, newest first. Each entry: **what** changed, **why**, **how**.

## 2026-11-29 — Step 2: domain core (rules engine, labeler, outbox, services)
- **What:** input parser/validator (xlsx + JSON, case-insensitive sheets/columns); pure rules engine and timers; deterministic pre-checks (opt-out, exclusivity, ad reuse); offline heuristic labeler; Gemini 3.8 Flash labeler with a zod-validated JSON schema; outbox gate; memory + Supabase stores; SQL migration; upload, reply, tick/summary, cost and correction services; 70 unit tests.
- **Why:** the brief's rules must be enforced in plain code, with the LLM only labelling replies.
- **How:** `decide(state, label)` is pure and unit-tested at the boundaries (14000 / 14001). Every email goes through `lib/email/outbox.ts` (prefix, opt-out, fee cap, idempotency, daily ceiling, retry). Counters are capped by DB CHECK constraints and optimistic `version` updates.

## 2026-11-29 — Step 1: project scaffold and docs
- **What:** Next.js 16 (App Router, TypeScript, Tailwind 4) scaffold; AGENTS.md, CLAUDE.md, README, docs (context, guardrails, deployment, runbook, cost, architecture, ADRs), `.env.example`, `.gitignore`, CI workflow skeleton.
- **Why:** Part 2 of the brief: context and rules must exist before feature code, so any Claude session can continue.
- **How:** `create-next-app`, then hand-written docs. No feature code yet.
