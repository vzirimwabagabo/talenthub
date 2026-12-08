# Security Architecture & Threat Model

This document describes the security controls implemented in TalentHub (`worker/` and `ui/`) as verified in the repository, plus remaining gaps and operational mitigations.

## 1. Authentication, Passwords, and Sessions

- **Password hashing (`worker/auth.js`):** PBKDF2-HMAC-SHA-256 with `600,000` iterations for new hashes, a `16`-byte random salt, and constant-time comparison. Successful sign-in upgrades older stored hashes. New and changed passwords require 15 characters; there is not yet a comprehensive breached-password blocklist.
- **Session tokens (`worker/auth.js`):** `32`-byte cryptographically random tokens (`crypto.getRandomValues`), base64url-encoded in the cookie, and stored in the configured database (`sessions.token_hash`) as SHA-256 digests (raw tokens are never stored or logged).
- **Cookie flags:** `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000` (30 days), with `; Secure` added automatically on `https:` requests.
- **Session rotation & revocation:**
  - `POST /api/auth/password` revokes all existing sessions for the user (`destroyAllUserSessions`) and issues a fresh rotated session cookie.
  - `PATCH /api/admin/users/:id` revokes all sessions when an administrator is demoted to `candidate`.
  - Admin suspension revokes every session and blocks new sign-ins until reactivation; admin deletion revokes sessions and removes account-owned records.
  - Admin role, suspension, reactivation, and deletion actions are recorded in `audit_logs`. The last active administrator cannot be suspended, demoted, or deleted, and administrators cannot change or delete their own account through Manage People.
  - `POST /api/auth/logout` and `DELETE /api/account` delete the session(s) from the configured database and clear the cookie.
- **Admin bootstrap (`worker/api.js`):**
  - Public "first registrant becomes administrator" is disabled by default.
  - A matching `ADMIN_INVITE_CODE` can claim the first-admin bootstrap once. A database compare-and-set claim prevents concurrent or later reuse; subsequent admins must be promoted by an existing admin or trusted operator.
  - Production bootstrap can register a candidate then promote that exact account through the configured database, or use the first-admin invite once. Do not expose the invite in client code or reuse it for later admin creation.
- **Admin MFA gap:** Native TOTP/WebAuthn MFA is not implemented in the zero-dependency Worker. **Production mitigation:** Place **Cloudflare Access (Zero Trust)** in front of `/admin` and `/api/admin/*` requiring MFA/SSO before requests reach the Worker.

## 2. Authorization, Input Validation, and Headers

- **Role & record-level access:** Every `/api/admin/*` handler invokes `requireAdmin(user)`. Candidate endpoints (`saved_jobs`, `saved_searches`, `applications`, `/api/account/*`) bind `user_id = ?` from the authenticated session (`user.id`), preventing IDOR across candidate CVs, profiles, alerts, and applications.
- **SQL injection defense:** Queries use `.prepare(...).bind(...)` parameterized bindings; `LIKE` queries escape `%`, `_`, and `\` via `escapeLike()` paired with `ESCAPE '\'`.
- **XSS / HTML sanitization:** External job descriptions are stripped of HTML tags and scripts via `stripHtml()` in `worker/feeds.js` and rendered as plain text in React. `injectSeoHead()` escapes HTML attributes and replaces `<` with `\u003c` inside JSON-LD.
- **CSRF & Origin protection (`worker/index.js`):** Non-GET/HEAD `/api/*` requests require a valid same-origin `Origin` or `Referer`; comparisons use the full origin (scheme, host, and port). If both are absent, only `Sec-Fetch-Site: same-origin` is accepted. Missing or malformed signals fail closed, alongside `SameSite=Lax` cookies.
- **Security headers (`worker/util.js`):**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Strict-Transport-Security: max-age=31536000` on HTTPS requests (no `includeSubDomains` or preload).
  - HTML `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
  - Note: Inline `<script type="application/ld+json">` is data-only (`application/ld+json`) and is not executed by `script-src 'self'`.
- **Rate limiting:** Best-effort per-isolate counters guard `login`, `register`, `reportJob`, and applications. Counters are ephemeral and not shared between Worker instances, so **configure Cloudflare WAF Rate Limiting Rules** in production for login, registration, reporting, and application routes.
- **Request bodies:** JSON bodies are streamed and capped at 128 KiB; malformed/non-object JSON is rejected.

## 3. Audit Logging & Data Protection

- **Audit log table (`audit_logs`):** Records `admin.job_created`, `admin.job_updated`, `admin.feeds_refreshed`, `admin.application_updated`, `admin.user_role_updated`, `admin.user_suspended`, `admin.user_reactivated`, `admin.user_deleted`, `admin.report_moderated`, `account.password_changed`, `account.exported`, and `account.deleted`.
- **Audit reliability:** Audit writes currently fail open after the associated account/admin mutation. This must be changed to transactional or otherwise durable audit capture before audit records can be treated as a complete security trail.
- **Log hygiene:** Passwords, raw session tokens, and full CV contents are never written to `audit_logs` or `console.error`.
- **Dependency audit status (verified locally):**
  - Root (`package.json`): `npm audit` reported **0 vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`).
  - UI (`ui/package.json`): `npm audit` reported **28 vulnerabilities** (`9 moderate, 19 high, 0 critical`) in frontend build/dev dependencies; `ui/dist` compiles to static JS/CSS assets with zero server-side Node runtime exposure.

## 4. Threat Scenarios & Mitigations

| Threat | Mitigation in Code | Operational / Cloudflare Mitigation |
| --- | --- | --- |
| **Account takeover / credential stuffing** | PBKDF2 600k, 15-character minimum, login rate limit, session rotation on password change | Enable Cloudflare WAF rate limiting on `/api/auth/login`; add and maintain a breached-password blocklist |
| **Admin compromise** | No default admin signup, `requireAdmin` on all admin routes, audit logs, session revocation on demotion | Enforce **Cloudflare Access** (MFA) on `/admin` and `/api/admin/*` |
| **Malicious or scam job feeds** | `stripHtml()`, `edited_by_admin` protection, user `POST /api/jobs/:id/report`, anti-fee warning | Admin moderation queue (`/api/admin/reports`) & source vetting |
| **Stale / expired listings** | 60-day global / 365-day Rwanda expiry, `noindex` on inactive job pages, `staleFeed` health signal | Monitor `GET /api/health` (`staleFeed: true` alerts) |
| **Scraping / API abuse** | Pagination capped (`pageSize <= 50`), no bulk CV/user public endpoints | Cloudflare Bot Fight Mode / WAF rate limits on `/api/jobs` |
| **PII / CV data leakage** | Built-in CV stored privately (`users.cv_data`), `noindex` + `Cache-Control: no-store` on private routes, `/api/account/export` & `DELETE /api/account` | Restrict database console access; encrypt backups and limit access |
