# Deployment, Operations, Backup & Search Console Guide

## 1. Hosting Architecture (Verified in Repository)

- **Compute & Routing:** Cloudflare Workers (`worker/index.js`, compiled to `dist/worker.js` via `scripts/build-worker.mjs`).
- **Static Assets:** React/Vite SPA (`ui/dist`) bound as `ASSETS` with `not_found_handling = "single-page-application"` (`wrangler.toml`).
- **Database:** **Neon Serverless Postgres** (`@neondatabase/serverless` via `DATABASE_URL`, with Cloudflare D1 `DB` fallback). Schema v4 and indexes are created automatically in `worker/db.js`.
- **Scheduled Ingestion:** Cron trigger `0 */2 * * *` (every 2 hours) calls `ensureSchema(env)` and `refreshJobs(env)` in `worker/ingest.js`.

## 2. Environments (Local, Staging, Production)

Never share a D1 database or secret between staging and production.

| Environment | Database (`DB`) | Secrets | Notes |
| --- | --- | --- | --- |
| **Local** | `.wrangler/state` (SQLite) | `.dev.vars` | Run `npm run dev` on `http://127.0.0.1:8787` |
| **Staging** | Dedicated D1 (`talent-hub-staging`) | `npx wrangler secret put --env staging ...` | Test migrations & feeds before prod |
| **Production** | Dedicated D1 (`talent-hub-prod`) | `npx wrangler secret put ...` | **Do not** set `ALLOW_FIRST_USER_ADMIN` |

### Environment Variables & Secrets
- `DATABASE_URL` *(recommended for production)*: Neon Postgres pooled connection string (`npx wrangler secret put DATABASE_URL`). Managed via `neon deploy` / `neon.ts` (`restless-tooth-80387532`).
- `ADMIN_INVITE_CODE` *(optional secret)*: Required during `/register` to create an admin account. Remove or rotate after onboarding admins.
- `RELIEFWEB_APPNAME` *(optional secret/var)*: Approved appname from `https://apidoc.reliefweb.int/#appname` to enable live East Africa humanitarian/NGO/UN jobs.
- `ALLOW_FIRST_USER_ADMIN` *(local bootstrap only)*: Leave **unset** in production so public signups can never self-promote to admin.

## 3. Custom Domain / Subdomain Setup (`.me` Domain)

TalentHub uses `url.origin` dynamically for `robots.txt`, `sitemap.xml`, canonical links, and cookie `Secure` flags — it does **not** assume it owns the apex `.me` domain.

1. Choose a subdomain (recommended if other projects live on the apex `.me` domain), e.g. `jobs.yourdomain.me` or `talenthub.yourdomain.me`.
2. In Cloudflare Dashboard → **Workers & Pages → talent-hub → Settings → Domains & Routes**, add a **Custom Domain** for `jobs.yourdomain.me` (Cloudflare automatically creates the proxied DNS record and TLS certificate without touching unrelated apex, `MX`, `TXT`, or other subdomain records).
3. If DNS is managed externally, create a `CNAME` record for `jobs` pointing to `<your-worker>.workers.dev` (never modify existing `MX`, `SPF`, `DKIM`, or unrelated `A`/`CNAME` records).
4. Verify HTTPS is enforced (`Always Use HTTPS` = On in Cloudflare SSL/TLS).

## 4. Safe First-Admin Bootstrap (Production)

1. Deploy with `ADMIN_INVITE_CODE` unset and `ALLOW_FIRST_USER_ADMIN` unset.
2. Register your operator account normally at `https://jobs.yourdomain.me/register` (it will be created as `candidate`).
3. Promote that single account via Wrangler CLI:
   ```bash
   npx wrangler d1 execute DB --remote --command="UPDATE users SET role = 'admin' WHERE email = 'operator@yourdomain.me'"
   ```
4. Protect `/admin` and `/api/admin/*` with **Cloudflare Access (Zero Trust)** requiring MFA.

## 5. Backups, Restore, Migrations & Rollback

- **D1 Time Travel & Backups:** Cloudflare D1 supports point-in-time recovery (Time Travel) and manual SQL exports:
  ```bash
  # Export full database backup
  npx wrangler d1 export DB --remote --output=backup-$(date +%F).sql
  # Check Time Travel info
  npx wrangler d1 time-travel info DB
  ```
- **Schema Migrations:** `worker/db.js` runs additive `ALTER TABLE` and `CREATE TABLE IF NOT EXISTS` statements once per isolate boot. Always test schema changes against a staging D1 database before deploying to production.
- **Worker Rollback:**
  ```bash
  npx wrangler deployments list
  npx wrangler rollback <deployment-id>
  ```
- **Health Monitoring:** Poll `GET /api/health` every 5 minutes. Alert if `ok !== true` or `staleFeed === true` (>6 hours since last successful ingest) or `feedErrors > 0`.

## 6. Deployment Steps & Post-Deploy Smoke Check

```bash
npm install
npm --prefix ui install
npm run check
npm run build
npx wrangler deploy
```
Then verify against production:
```bash
node scripts/smoke-test.mjs https://jobs.yourdomain.me
```
*(Note: pass `TH_ADMIN_INVITE_CODE` only if testing on staging with an invite code; do not run destructive smoke tests against live production user data without cleaning up test accounts.)*

## 7. Google Search Console & Indexing Guide

Google Search Console is for **ownership verification, crawl diagnostics, and sitemap submission** (it does not host the site).

1. **Verify Domain Ownership:** In Google Search Console, add a **Domain** or **URL-prefix** property for `https://jobs.yourdomain.me` and add the Google `TXT` verification record to your DNS (**do not** overwrite existing `TXT`/SPF records).
2. **Submit Sitemap:** Submit `https://jobs.yourdomain.me/sitemap.xml` in Search Console → Sitemaps.
3. **Verify `robots.txt` & Private Exclusions:** Confirm `https://jobs.yourdomain.me/robots.txt` disallows `/admin`, `/dashboard`, `/profile`, `/saved`, `/login`, `/register`, `/api/` and that those pages return `X-Robots-Tag: noindex, nofollow`.
4. **Structured Data (`JobPosting`) Policy Check:**
   - TalentHub emits `JobPosting` JSON-LD **only** on active individual `/jobs/:id` pages (never on `/jobs` search listings), and automatically switches expired/inactive `/jobs/:id` pages to `noindex`.
   - Aggregated third-party job listings are subject to Google's Job Posting policies (original source attribution, accurate expiration, no misleading location). Do **not** assume every aggregated listing qualifies for Google's Job Experience until verified in Search Console's Rich Results / Enhancements report.
5. **Official Google Search Central Documentation:**
   - JobPosting structured data & expiration rules: https://developers.google.com/search/docs/appearance/structured-data/job-posting
   - Sitemaps overview: https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview
   - Robots.txt & `noindex`: https://developers.google.com/search/docs/crawling-indexing/robots/intro
   - Search Console DNS verification: https://support.google.com/webmasters/answer/9008080

## 8. Incident Response Contacts (Operator to Populate)

- **Primary On-Call / Platform Owner:** `[Operator Name / Email]`
- **Security / Data Breach Contact:** `[Security Email / DPO Contact]`
- **Rwanda NCSA Data Protection Office (if applicable):** `https://dpo.gov.rw`
- **Kenya ODPC (if applicable):** `https://www.odpc.go.ke`
