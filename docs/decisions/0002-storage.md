# ADR 0002: Supabase Postgres with an in-memory store for dev/CI
- **Status:** accepted (2026-11-29)
- **Decision:** A `Store` interface with two implementations. `SupabaseStore` (supabase-js, service-role key, server-only) is used whenever `SUPABASE_URL` is set. `MemoryStore` is used for local dev, unit tests and CI evals. On Vercel (`VERCEL=1`) without Supabase, the API returns 503: serverless memory is not durable, and failing loudly beats losing state.
- **Concurrency:** invitations carry a `version`; updates are conditional (`where version = ?`). Counters have DB CHECK constraints (≤ 1). Emails have a unique `idempotency_key`.
