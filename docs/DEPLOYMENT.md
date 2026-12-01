# Deployment

**Production:** https://glowleaf-creator-outreach-ten.vercel.app (Vercel project `vishu-mesa/glowleaf-creator-outreach`).
Git integration is connected (2026-12-01): every push to `main` deploys to production. Emergency fallback (from a clean, pushed HEAD only):
`vercel deploy --prod --build-env APP_COMMIT_SHA=$(git rev-parse HEAD)`

## 1. Supabase
**Done (2026-12-01):** provisioned as `glowleaf-outreach` via the Vercel Marketplace (`vercel integration add supabase`), which sets the env vars automatically; migration applied. Manual route for a fresh setup:
1. Create a project (region close to Mumbai, e.g. `ap-south-1`).
2. SQL editor → run `supabase/migrations/0001_init.sql`.
3. Project settings → API: copy the **Project URL** (`SUPABASE_URL`) and the **service_role** key (`SUPABASE_SERVICE_ROLE_KEY`). The service key is used only server-side.

## 2. Resend
1. Create an API key (`RESEND_API_KEY`).
2. `RESEND_FROM`: a verified-domain address, or `Glowleaf <onboarding@resend.dev>` for the test sender (which can only deliver to the account owner's address).

## 3. Gemini
Google AI Studio → API key → `GEMINI_API_KEY`.

## 4. Vercel (deploy from GitHub)
1. Vercel → Add New → Project → import `Vishweshwar-Mesa/glowleaf-creator-outreach` (Git integration; every push to `main` deploys).
2. Settings → Environment Variables: set every name in `.env.example`. Use `EMAIL_MODE=sandbox` for grading; switch to `live` for the real demo.
3. Verify: `curl https://<app>/api/status` shows `storage: "supabase"` and the commit SHA (`VERCEL_GIT_COMMIT_SHA`).

## 5. Scheduler for /api/tick
The Vercel Hobby plan only allows daily cron, so pick one:
- **Supabase pg_cron + pg_net** (every minute):
  ```sql
  select cron.schedule('glowleaf-tick', '* * * * *', $$
    select net.http_post(url := 'https://<app>/api/tick',
      headers := jsonb_build_object('Authorization', 'Bearer <TICK_SECRET>', 'Content-Type', 'application/json'),
      body := '{}'::jsonb) $$);
  ```
  (The secret then lives in the Supabase DB, not in git.) **Done 2026-12-02:** job `glowleaf-tick` is active on the production database; check runs with `select status_code, created from net._http_response order by id desc limit 5`.
- **GitHub Actions** `.github/workflows/tick.yml` (every 5 min, best effort) using repo secrets `APP_URL` and `TICK_SECRET`.
- Plus the **lazy tick**: `GET /api/status` and `POST /api/replies` run due timers too, so state advances whenever anyone looks.

## 6. Release check
`git rev-parse HEAD` must equal `git rev-parse origin/main`, and `/api/status` → `commit` must equal it as well.

## 7. Real email (live mode, ADR 0011)
1. Resend → Domains: add your domain, add the DNS records it shows, wait for "Verified" (sending).
2. Resend → Receiving: enable receiving for the domain (MX record) or use the receiving address Resend gives you.
3. Resend → Webhooks: add `https://glowleaf-creator-outreach-ten.vercel.app/api/inbound`, event `email.received`; copy its signing secret.
4. Vercel env (Production): `RESEND_FROM="Glowleaf <outreach@your-domain>"`, `RESEND_REPLY_TO=replies@<receiving domain>`, `RESEND_WEBHOOK_SECRET=<signing secret>`, then `EMAIL_MODE=live`, redeploy.
5. Test: upload a roster whose creator email is your own test inbox, reply "yes" from it, and watch the invitation turn CONFIRMED. `@example.com` rows are stored but never sent.

## 8. The live copy (Gmail via Google OAuth, ADR 0014)
- Vercel project **glowleaf-outreach-live**, same GitHub repo. Env (Production): `EMAIL_MODE=live`, `EMAIL_PROVIDER=gmail`, `ALLOWED_EMAILS=<manager's Google email>` (the only account that can be connected), `AUTH_SECRET`, `TICK_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SCHEMA=live`, and `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. Optional: `GEMINI_API_KEY`.
- Database: schema `live` in the same Supabase project (migrations 0001-0003 applied with `search_path=live`; exposed via `pgrst.db_schemas`; grants to `service_role` only).
- Cron: a second pg_cron job `glowleaf-live-tick` calls `https://<live>/api/tick` every minute with the live TICK_SECRET; it also reads new Gmail replies.

### Google Cloud setup (once, in the owner's browser)
1. console.cloud.google.com → signed in with the Mesa account → new project "Glowleaf Outreach".
2. APIs & Services → Library → **Gmail API** → Enable.
3. **OAuth consent screen** (Google Auth Platform → Branding/Audience): app name "Glowleaf Creator Outreach", support email = yours. **Audience: Internal** if offered (Mesa Workspace; no 7-day expiry, no verification); otherwise External + add yourself under Test users.
4. **Data access → Add scopes:** `.../auth/gmail.send`, `.../auth/gmail.readonly`, plus openid/email/profile.
5. **Clients → Create client → Web application.** Authorised redirect URI: `https://<live domain>/api/auth/google/callback`.
6. Copy the Client ID and Client secret into the live project's env (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`), redeploy, open the live URL → Settings → Connect Gmail → Send me a test email. (`REQUIRE_LOGIN` is no longer read; it can be deleted.)
