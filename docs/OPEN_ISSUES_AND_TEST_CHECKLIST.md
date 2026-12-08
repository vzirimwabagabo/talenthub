# Launch Readiness: Remaining Work

The completed fixes below were deployed and verified as recorded. Remaining items still need operator or product work; this document is not a compliance certificate.

## 1. Resolved in Code

- First-admin bootstrap is an atomic, database-backed one-time claim; invite codes cannot promote later signups.
- Mutation CSRF checks compare full origins and reject requests without a valid `Origin`, `Referer`, or same-origin Fetch Metadata signal.
- API JSON request bodies are streamed with a 128 KiB limit; malformed JSON and non-object values are rejected.
- New passwords require 15 characters, use PBKDF2-HMAC-SHA-256 at 600,000 iterations, and older hashes upgrade after successful login.
- Password hashing uses Node's supported crypto PBKDF2 implementation on Cloudflare Workers; Web Crypto rejects this app's 600,000-iteration setting.
- HTTPS responses set HSTS; security-sensitive mutations use application-level rate limits.
- Login, registration, application, and job-report limits use a per-identity SQLite Durable Object counter shared across Worker isolates and locations.
- The jobs catalogue filter column now has a zero minimum width so long native-select options cannot force mobile page overflow.
- The mutating API smoke suite now requires `TH_ALLOW_MUTATING_TESTS=true`, including for localhost, to reduce the risk of running it against a real database.
- JobPosting markup now uses the source publication date and full description, and is omitted when no source publication date exists.
- MIFOTRA's public open-advertisements API is imported. The Worker decodes its deflate-wrapped response, excludes internal-only and expired roles, preserves public deadlines, and links to the official application page.
- Job in Rwanda ingestion excludes procurement notices, including supply/delivery Terms of Reference, from the vacancy catalogue.
- GitHub Actions CI runs type checking, all six unit-test scripts, and the production build on pushes to `main` and pull requests.

## 2. Production Operator Work Still Required

1. **Admin MFA and route protection:** Configure Cloudflare Access to require MFA for `/admin` and `/api/admin/*`. Verify custom-domain and `workers.dev` reachability; disable `workers.dev` if it provides a path around the policy. Native account MFA is not implemented in the app.
2. **Admin bootstrap:** The configured Neon database has four administrator accounts, so first-admin bootstrap is not needed; `ADMIN_INVITE_CODE` is intentionally absent. Keep new admin grants under an existing administrator/operator process.
3. **Edge rate limiting:** Consider Cloudflare WAF rate-limiting rules as an additional edge layer. Application-level Durable Object limits now provide shared enforcement inside the Worker.
4. **Public privacy notice and terms:** Publish user-facing privacy and terms pages after confirming operator identity, purposes/legal bases, contact and rights request channel, hosting/backup locations, processors, cross-border transfer basis, and retention periods. The internal matrix in `docs/PRIVACY_AND_LEGAL_MATRIX.md` is not a public notice.
5. **Jurisdiction review:** Ask qualified Rwanda/Kenya counsel or the relevant regulator to confirm applicable registrations, data residency/transfer requirements, and breach process for the actual operating entity and hosting regions. Repository review cannot establish legal applicability.
6. **Audit durability and retention:** Audit insertion errors are currently logged and swallowed after sensitive actions. Make sensitive mutations and audit writes atomic/durable, restrict audit access, and set an approved retention/deletion schedule before relying on the logs.
7. **Password blocklist:** Add a maintained compromised/common-password blocklist. The 15-character minimum does not itself meet that control.
8. **Password recovery:** Implement an email-based reset flow with expiring, single-use tokens and configure delivery. The app currently has no forgot-password page or email delivery service.
9. **Accessibility:** Complete manual WCAG 2.2 AA screen-reader, contrast, zoom, and keyboard checks; 375px mobile overflow was resolved and verified, with broader device coverage still needed.
10. **Dependency advisories:** CI is in place. Root and UI `npm audit` both report zero vulnerabilities after updating Vite/React Router and removing unused Zod/form-resolver and typography dependencies.
11. **Domain and indexing:** Bind the production custom domain, verify TLS, verify Google Search Console ownership, and submit `/sitemap.xml`. Confirm source terms allow each feed's display and linking.

## 3. Further Operator Choices

- Set an audit-log retention period based on the approved purpose and legal obligations.
- Decide whether to configure ReliefWeb API credentials, email/SMS alerts, and self-hosted fonts.
- Decide which supported countries and languages are in scope and reflect that in the published privacy notice and user-facing eligibility language.

## 4. Manual Verification Record

On 2026-12-04, the production Worker was deployed with Durable Object rate limits, asset security headers, faster schema readiness, and the PBKDF2 runtime compatibility fix. The live logs identified Web Crypto's 100,000-iteration ceiling as the registration failure. Password hash test passed (1/1), rate-limit tests passed (4/4), signup validation tests passed (5/5), schema readiness passed (1/1), UI typecheck passed, and production build completed. Live read-only API QA passed (21/21) with no request over two seconds. At a 375px viewport the jobs document width matched its content viewport, no elements overflowed, and no browser console errors were present. The mutating smoke suite refuses to run without explicit opt-in. A read-only lookup found four administrator accounts in the configured Neon database; neither `vzirimwabgabo0@gmail.com` nor `vzirimwabgabo1@gmail.com` has an account there. Account recovery cannot be used because the app has no reset flow or mail provider. Authenticated flows remain unverified until the user retries registration after this deployment.

On 2026-12-08, Worker version `137b7b15-6ab6-452f-ba5d-f2f77c6eb3cf` was deployed with the MIFOTRA importer, source display, and Job in Rwanda procurement filter. The correct public hostname is `talent-hub.vzirimwabgabo0.workers.dev`; an earlier shared link omitted an `a` from the account subdomain. Production read-only API QA passed (21/21); the initial health and SQL-shaped search requests were slightly over the 2-second target at 2.1s and 2.5s. The production Rwanda API returned 32 MIFOTRA public vacancies, all labeled government-direct, with no procurement-style listings in that source. Six local test suites passed (24 tests); type checking, production build, and both root/UI dependency audits passed. CI also runs these checks automatically.
