# Security Architecture & Threat Model

This document describes the security controls implemented in TalentHub (`worker/` and `ui/`) as verified in the repository, plus remaining gaps and operational mitigations.

## 1. Authentication, Passwords, and Sessions

- **Password hashing (`worker/auth.js`):** PBKDF2-HMAC-SHA256 with `120,000` iterations, `16`-byte random salt, and constant-time comparison (`diff |= ...`).
- **Session tokens (`worker/auth.js`):** `32`-byte cryptographically random tokens (`crypto.getRandomValues`), base64url-encoded in the cookie, and stored in D1 (`sessions.token_hash`) as SHA-256 digests (raw tokens are never stored in D1 or logged).
- **Cookie flags:** `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000` (30 days), with `; Secure` added automatically on `https:` requests.
- **Session rotation & revocation:**
  - `POST /api/auth/password` revokes all existing sessions for the user (`destroyAllUserSessions`) and issues a fresh rotated session cookie.
  - `PATCH /api/admin/users/:id` revokes all sessions when an administrator is demoted to `candidate`.
  - `POST /api/auth/logout` and `DELETE /api/account` delete the session(s) from D1 and clear the cookie.
- **Admin bootstrap (`worker/api.js`):**
  - Public "first registrant becomes administrator" is **disabled by default**.
  - `register()` only grants `admin` if a matching `ADMIN_INVITE_CODE` secret is provided OR `ALLOW_FIRST_USER_ADMIN === '1'` is explicitly set (intended only for local/initial bootstrap and must be unset in production).
  - Recommended production bootstrap: deploy with `ADMIN_INVITE_CODE` unset, register your operator account as a `candidate`, promote it once via `wrangler d1 execute DB --remote --command="UPDATE users SET role='admin' WHERE email='...'"`, or use a one-time `ADMIN_INVITE_CODE` and delete the secret immediately after.
- **Admin MFA gap:** Native TOTP/WebAuthn MFA is not implemented in the zero-dependency Worker. **Production mitigation:** Place **Cloudflare Access (Zero Trust)** in front of `/admin` and `/api/admin/*` requiring MFA/SSO before requests reach the Worker.

## 2. Authorization, Input Validation, and Headers

- **Role & record-level access:** Every `/api/admin/*` handler invokes `requireAdmin(user)`. Candidate endpoints (`saved_jobs`, `saved_searches`, `applications`, `/api/account/*`) bind `user_id = ?` from the authenticated session (`user.id`), preventing IDOR across candidate CVs, profiles, alerts, and applications.
- **SQL injection defense:** All D1 queries use `.prepare(...).bind(...)` parameterized bindings; `LIKE` queries escape `%`, `_`, and `\` via `escapeLike()` paired with `ESCAPE '\'`.
- **XSS / HTML sanitization:** External job descriptions are stripped of HTML tags and scripts via `stripHtml()` in `worker/feeds.js` and rendered as plain text in React. `injectSeoHead()` escapes HTML attributes and replaces `<` with `\u003c` inside JSON-LD.
- **CSRF & Origin protection (`worker/index.js`):** Non-GET/HEAD `/api/*` requests verify `isSameOrigin(request)` (matching `Origin` host to request host) alongside `SameSite=Lax` cookies.
- **Security headers (`worker/util.js`):**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - HTML `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
  - Note: Inline `<script type="application/ld+json">` is data-only (`application/ld+json`) and is not executed by `script-src 'self'`.
- **Rate limiting:** Per-isolate sliding-window counters guard `login`, `register`, and `reportJob`. Because Worker isolates are ephemeral and per-POP, **configure Cloudflare WAF Rate Limiting Rules** in production for `/api/auth/*`, `/api/jobs/*/report`, and `/api/jobs/*/apply`.

## 3. Audit Logging & Data Protection

- **Audit log table (`audit_logs`):** Records `admin.job_created`, `admin.job_updated`, `admin.feeds_refreshed`, `admin.application_updated`, `admin.user_role_updated`, `admin.report_moderated`, `account.password_changed`, `account.exported`, and `account.deleted`.
- **Log hygiene:** Passwords, raw session tokens, and full CV contents are never written to `audit_logs` or `console.error`.
- **Dependency audit status (verified locally):**
  - Root (`package.json`): `npm audit` reported **0 vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`).
  - UI (`ui/package.json`): `npm audit` reported **28 vulnerabilities** (`9 moderate, 19 high, 0 critical`) in frontend build/dev dependencies; `ui/dist` compiles to static JS/CSS assets with zero server-side Node runtime exposure.

## 4. Threat Scenarios & Mitigations

| Threat | Mitigation in Code | Operational / Cloudflare Mitigation |
| --- | --- | --- |
| **Account takeover / credential stuffing** | PBKDF2 120k, login rate limit, session rotation on password change | Enable Cloudflare WAF rate limiting on `/api/auth/login` |
| **Admin compromise** | No default admin signup, `requireAdmin` on all admin routes, audit logs, session revocation on demotion | Enforce **Cloudflare Access** (MFA) on `/admin` and `/api/admin/*` |
| **Malicious or scam job feeds** | `stripHtml()`, `edited_by_admin` protection, user `POST /api/jobs/:id/report`, anti-fee warning | Admin moderation queue (`/api/admin/reports`) & source vetting |
| **Stale / expired listings** | 60-day global / 365-day Rwanda expiry, `noindex` on inactive job pages, `staleFeed` health signal | Monitor `GET /api/health` (`staleFeed: true` alerts) |
| **Scraping / API abuse** | Pagination capped (`pageSize <= 50`), no bulk CV/user public endpoints | Cloudflare Bot Fight Mode / WAF rate limits on `/api/jobs` |
| **PII / CV data leakage** | Built-in CV stored privately (`users.cv_data`), `noindex` + `Cache-Control: no-store` on private routes, `/api/account/export` & `DELETE /api/account` | Restrict D1 console access; encrypt backups if exported off-Cloudflare |
