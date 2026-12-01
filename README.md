# TalentHub

TalentHub is a refugee-focused job discovery and application platform prioritized for candidates in **Rwanda and East Africa**, alongside global remote opportunities. It aggregates **live job listings** across **Remote, Hybrid, and On-site** roles from verified public feeds into one searchable catalogue, removes barriers like mandatory hosted PDFs through a **Built-In CV Builder**, matches candidates by **spoken languages and skills**, and provides **Saved Job Alerts** and an **administrator review pipeline**.

> [!NOTE]
> The legacy Express/MongoDB prototype in `api/` is kept only as historical reference and is **not** part of the running application.

---

## Key Features

### 1. Real-Time Multi-Source Job Feeds
- Aggregates live listings every **2 hours** (cron `0 */2 * * *`), on first load, when stale (>2 hours), or on-demand by an administrator (`POST /api/admin/refresh`).
- Automatically classifies every role into:
  - **Work Mode:** `remote`, `hybrid`, or `onsite`
  - **Country / Region:** Rwanda, Kenya, Uganda, Tanzania, Burundi, DR Congo, Europe, Worldwide, etc.
  - **Eligibility & Pathway Tags:** `Rwanda Priority`, `East Africa`, `No Location Barrier`, `NGO & Humanitarian`, `Entry-Level Friendly`, `Support & Operations`, `Multilingual`
- Rwanda & NGO feeds use a **365-day** retention window; global remote feeds expire after **60 days**.

### 2. Built-In CV / Resume Builder & PDF Export
- Candidates without an external Google Drive or hosted PDF link can build a structured CV directly in **Profile (`/profile`)** with:
  - Professional summary
  - Work experience entries (role, company/organization, period, achievements)
  - Education entries (degree/certificate, institution, year)
  - Certifications & training
  - Spoken languages and core skills
- Includes a live formatted **CV Preview** and a **Download / Print PDF** button (`@media print` isolates `.cv-print-sheet` for clean A4 output).
- When applying to any role on `/jobs/:id`, candidates can check **Use my TalentHub Built-In CV** (`talenthub://cv/<userId>`), removing the requirement for an external `resumeUrl`.

### 3. Spoken Language & Skill Matching
- Candidates select spoken languages (**English, French, Kinyarwanda, Swahili, Arabic**, plus custom entries) and skills in `/profile`.
- `GET /api/jobs/recommended` scores active listings against the candidate's languages, skills, and Rwanda/No Location Barrier fit, displaying tailored recommendations with match reasons on `/dashboard`.

### 4. Saved Job Alerts
- On `/jobs`, signed-in users can click **Save search alert** to persist any combination of filters (`q`, `location`, `workMode`, `country`, `eligibility`, `category`, `source`).
- On `/dashboard`, the **Saved Job Alerts** panel displays live total matching roles and new roles posted since the alert was last checked.

### 5. Security & Administration
- PBKDF2 password hashing and `HttpOnly` session cookies (`th_session`).
- First account becomes administrator when `ADMIN_INVITE_CODE` is unset; when `ADMIN_INVITE_CODE` is configured, admin registration requires the invite code.
- Role-based access control on `/api/admin/*`, same-origin verification on mutations, login rate limiting, HTML stripping on external feeds, and strict security headers.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **API & Cron** | Cloudflare Worker (ES modules) |
| **Database** | **Neon Serverless Postgres** (`@neondatabase/serverless` via `DATABASE_URL`, with Cloudflare D1 fallback) — auto-migrated on first request |
| **Frontend** | React 18 + TypeScript + Vite + Tailwind CSS (Deep Teal & Warm Peach palette) |
| **Verification** | TypeScript (`tsc --noEmit`) + End-to-End Smoke Suite (`scripts/smoke-test.mjs`, 68 checks) |

---

## Live Job Sources

| Source | Focus | Format |
| --- | --- | --- |
| **Mucuruzi (Rwanda)** | Kigali & Rwanda jobs, internships, consultancies (`categories=2,548,2398`) | WordPress REST API |
| **Remotive** | Global remote tech, support, operations | JSON API |
| **Jobicy** | Global remote listings (`https://jobicy.com/feed/newjobs`) | XML Feed |
| **Arbeitnow** | Europe & remote roles (remote, hybrid, on-site) | JSON API |
| **RemoteOK** | Global remote software, design, support | JSON API |
| **Himalayas** | Global remote roles with location restrictions | JSON API |
| **WeWorkRemotely** | Global remote programming, design, support | RSS Feed |
| **Working Nomads** | Global remote curated roles | JSON API |
| **ReliefWeb** *(optional)* | Rwanda & East Africa humanitarian/NGO/UN jobs (`RWA`, `UGA`, `KEN`, `BDI`, `TZA`, `COD`) | JSON API v2 (auto-enabled when `RELIEFWEB_APPNAME` is set) |

Each listing links directly to its verified original posting and credits its source.

---

## Database Schema (v3)

Schema bootstrap and automatic v1/v2 → v3 migrations run in [`worker/db.js`](file:///c:/Users/USER/Desktop/talent-hub/worker/db.js):

- `users` — accounts, profile fields, `languages`, `cv_data` (JSON), `resume_url`, `role`
- `sessions` — hashed session tokens and expiration timestamps
- `jobs` — normalized listings with `work_mode`, `country`, `refugee_tags`, `search_text`, `is_active`
- `applications` — candidate applications (`submitted`, `reviewing`, `interview`, `offer`, `rejected`, `withdrawn`)
- `saved_jobs` — bookmarked roles per user
- `saved_searches` — saved job alerts (`query_json`, `last_checked_at`)
- `meta` — `schema_version`, `last_ingest`, `last_ingest_attempt`

---

## API Endpoints

Routed in [`worker/index.js`](file:///c:/Users/USER/Desktop/talent-hub/worker/index.js) and implemented in [`worker/api.js`](file:///c:/Users/USER/Desktop/talent-hub/worker/api.js):

### Public
- `GET /api/health` — service status and `adminInviteConfigured` flag
- `GET /api/stats` — counts of active jobs, companies, applications, candidates
- `GET /api/jobs` — search & filter (`q`, `location`, `workMode`, `remote`, `country`, `eligibility`, `postedWithin`, `category`, `type`, `source`, `sort`, `page`, `pageSize`)
- `GET /api/jobs/filters` — available categories, types, sources, workModes, countries, eligibilityTags, and last sync metadata
- `GET /api/jobs/:id` — job detail (plus user's application & saved status if authenticated)

### Authentication & Candidate
- `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me`
- `PATCH /api/profile` — update profile, `languages`, and `cvData`
- `POST /api/auth/password` — change password
- `GET /api/jobs/recommended` — language & skill matched roles
- `POST /api/jobs/:id/apply` — apply using external `resumeUrl` or `useBuiltCv: true`
- `POST /api/jobs/:id/save` · `DELETE /api/jobs/:id/save` · `GET /api/saved`
- `GET /api/applications` · `POST /api/applications/:id/withdraw`
- `GET /api/alerts` · `POST /api/alerts` · `POST /api/alerts/:id/ack` · `DELETE /api/alerts/:id`

### Administrator (`role = 'admin'`)
- `GET /api/admin/overview` — marketplace totals, pipeline counts, recent activity
- `GET /api/admin/jobs` · `POST /api/admin/jobs` · `PATCH /api/admin/jobs/:id`
- `POST /api/admin/refresh` — trigger live feed sync
- `GET /api/admin/applications` · `PATCH /api/admin/applications/:id`
- `GET /api/admin/users` · `PATCH /api/admin/users/:id`

---

## Local Development

```bash
npm install
npm --prefix ui install
npm run build        # builds UI (ui/dist) and Worker bundle (dist/worker.js)
npm run dev          # starts Wrangler dev server at http://127.0.0.1:8787
```

For fast frontend iteration alongside the Worker:
```bash
npm run dev:ui       # Vite dev server on port 5173 (proxies /api to 8787)
```

### Environment Variables (`.dev.vars` / `wrangler.toml`)
- `ADMIN_INVITE_CODE` *(optional)* — invite code required to register an admin account when an admin already exists.
- `RELIEFWEB_APPNAME` *(optional)* — free approved appname from [ReliefWeb API](https://apidoc.reliefweb.int/#appname) to enable East Africa humanitarian/NGO/UN jobs.

### Local D1 State
Local SQLite state is stored in `.wrangler/state`. To reset the local database, stop the dev server and delete `.wrangler/state`.

---

## Verification & Testing

```bash
npm run check        # TypeScript check (ui/tsconfig.app.json)
npm run build        # Production UI + Worker build
npm run test:api     # 68 end-to-end API, security & SEO checks (scripts/smoke-test.mjs)
```

If `ADMIN_INVITE_CODE` is configured in `.dev.vars`, pass it when running the smoke suite:
```powershell
$env:TH_ADMIN_INVITE_CODE="your_invite_code"; node scripts/smoke-test.mjs
```

---

## Deployment

Built for Cloudflare Workers + Static Assets (`wrangler.toml` & `sites.manifest.json`):
- **Worker bundle:** `dist/worker.js`
- **Static assets:** `ui/dist`
- **Required D1 binding:** `DB`

Run `npm run build` and deploy via Wrangler or your Cloudflare hosting integration. Schema creation and migrations run automatically on first request.

---

## Project Layout

```text
worker/              Cloudflare Worker API (index.js, api.js, auth.js, db.js, feeds.js, ingest.js, util.js)
ui/                  React 18 + TypeScript + Tailwind client (pages, components, lib)
scripts/             Worker build script (build-worker.mjs) and 68-check smoke suite (smoke-test.mjs)
docs/                Security/threat model, privacy & legal-readiness matrix, deployment/ops, checklist
neon.ts              Neon Postgres project & branch policy configuration
dist/                Compiled Worker output (dist/worker.js)
wrangler.toml        Cloudflare Worker, D1, Assets, and Cron configuration
sites.manifest.json  Deployment manifest
api/                 Legacy Express prototype (unused)
```
