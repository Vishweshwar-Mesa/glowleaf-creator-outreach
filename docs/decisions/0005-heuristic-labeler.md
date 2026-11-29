# ADR 0005: Offline heuristic labeler
- **Status:** accepted (2026-11-29)
- **Decision:** When `GEMINI_API_KEY` is absent (local, CI), a regex labeler produces the same zod-validated label shape. Evals run in CI against it, so the rules engine is tested end-to-end without network or keys. With a key, Gemini is used and the same evals can be run against the deployed sandbox (`BASE_URL=... npm run evals`). `/api/status` reports which labeler is active.
