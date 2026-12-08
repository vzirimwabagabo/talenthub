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
- **Admin sign-in route:** `/admin` displays a separate admin sign-in form, preserves server-side `requireAdmin` checks, rejects candidate accounts, and is linked from the public home navigation. This is not a second authentication factor.
- **Compromised-password screening:** Password creation and changes check a local short blocklist and Have I Been Pwned's padded k-anonymity range API. Only the first five characters of the SHA-1 digest are sent; the complete password and hash are not. Screening fails closed if the service cannot be reached.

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
  - HTML `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
  - Note: Inline `<script type="application/ld+json">` is data-only (`application/ld+json`) and is not executed by `script-src 'self'`.
- **Rate limiting:** Durable Object counters guard login, registration, report, and application endpoints across Worker instances. Cloudflare WAF rules remain a useful additional edge layer.
- **Request bodies:** JSON bodies are streamed and capped at 128 KiB; malformed/non-object JSON is rejected.

## 3. Audit Logging & Data Protection

- **Audit log table (`audit_logs`):** Records `admin.job_created`, `admin.job_updated`, `admin.feeds_refreshed`, `admin.application_updated`, `admin.user_role_updated`, `admin.user_suspended`, `admin.user_reactivated`, `admin.user_deleted`, `admin.report_moderated`, `account.password_changed`, `account.exported`, and `account.deleted`.
- **Audit reliability and retention:** Records are stored in the configured application database, can be browsed in pages and downloaded by an administrator, and are pruned after 365 days by scheduled cleanup. Audit writes still fail open after some associated account/admin mutations; transactional capture and independent backup/archive are required before treating them as a complete disaster-recovery trail.
- **Log hygiene:** Passwords, raw session tokens, and full CV contents are never written to `audit_logs` or `console.error`.
- **Dependency audit status (verified locally):**
  - Root (`package.json`): `npm audit` reported **0 vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`).
  - UI (`ui/package.json`): `npm audit` reported **0 vulnerabilities** in the current dependency tree. Re-run audits continuously; a clean audit is not proof of vulnerability-free code.

## 4. Threat Scenarios & Mitigations

| Threat | Mitigation in Code | Operational / Cloudflare Mitigation |
| --- | --- | --- |
| **Account takeover / credential stuffing** | PBKDF2 600k, 15-character minimum, breached-password screening, shared login limits, session rotation on password change | Add Cloudflare WAF limits and monitor login anomalies |
| **Admin compromise** | No default admin signup, separate `/admin` sign-in, `requireAdmin` on all admin routes, audit logs, session revocation on demotion | Enforce **Cloudflare Access** (MFA) on `/admin` and `/api/admin/*` |
| **Malicious or scam job feeds** | `stripHtml()`, `edited_by_admin` protection, user `POST /api/jobs/:id/report`, anti-fee warning | Admin moderation queue (`/api/admin/reports`) & source vetting |
| **Stale / expired listings** | 60-day global / 365-day Rwanda expiry, `noindex` on inactive job pages, `staleFeed` health signal | Monitor `GET /api/health` (`staleFeed: true` alerts) |
| **Scraping / API abuse** | Pagination capped (`pageSize <= 50`), no bulk CV/user public endpoints | Cloudflare Bot Fight Mode / WAF rate limits on `/api/jobs` |
| **PII / CV data leakage** | Built-in CV stored privately (`users.cv_data`), `noindex` + `Cache-Control: no-store` on private routes, `/api/account/export` & `DELETE /api/account` | Restrict database console access; encrypt backups and limit access |
