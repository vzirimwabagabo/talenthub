# Open Issues, Launch Blockers & Verification Checklist

## 1. Prioritized Open Issues

### Launch Blockers (Must Complete Before Public Production Launch)
1. **Operator Admin Bootstrap & Cloudflare Access MFA:** Set up Cloudflare Access (Zero Trust) with MFA in front of `/admin` and `/api/admin/*`, and promote the first operator account via `wrangler d1 execute` (leaving `ALLOW_FIRST_USER_ADMIN` unset).
2. **Cloudflare WAF Rate Limiting:** Configure WAF rate-limiting rules on `/api/auth/login`, `/api/auth/register`, `/api/jobs/*/report`, and `/api/jobs/*/apply` so brute-force protection works globally across all edge POPs (supplementing the per-isolate counters in `worker/api.js`).
3. **Custom Domain TLS & Search Console Verification:** Bind the `.me` subdomain in Cloudflare Workers, verify DNS `TXT` in Google Search Console, and submit `/sitemap.xml`.
4. **Privacy Notice & Legal Counsel Confirmation:** Confirm operator legal entity, target countries, and D1 cross-border transfer disclosures with local counsel (Rwanda NCSA Law No. 058/2021; Kenya ODPC DPA 2019).

### Operator Decisions Required
1. **ReliefWeb Integration:** Register a free `appname` at `https://apidoc.reliefweb.int/#appname` and set `RELIEFWEB_APPNAME` in production secrets to unlock UN/NGO/humanitarian jobs across Rwanda and East Africa.
2. **Email / SMS Alert Delivery:** Decide whether to keep Saved Job Alerts in-app only (zero third-party email PII transfer) or integrate a transactional email provider with explicit opt-in & unsubscribe.
3. **Self-Hosted Fonts:** Decide whether to bundle `Inter` and `Plus Jakarta Sans` locally in `ui/public/fonts/` to eliminate requests to `fonts.googleapis.com`.

### Later Enhancements
1. **Admin UI Tabs for Reports & Audit Logs:** Backend endpoints `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`, and `GET /api/admin/audit` are live and tested; add dedicated UI tabs in `ui/src/pages/Admin.tsx` for one-click visual moderation in addition to API access.
2. **Multilingual UI Localization:** Add full UI translations for French, Kinyarwanda, and Swahili with human review for safety-critical eligibility and privacy notices.
3. **UI Build Dependency Upgrades:** Monitor Vite/Rollup/Tailwind major upgrades to clear the 28 dev/build-time `npm audit` advisories in `ui/`.

---

## 2. Automated Verification Status (Observed)

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| TypeScript check | `npm run check` | **Passed** (0 errors) | Verified after final code changes |
| Production build | `npm run build` | **Passed** | Built `ui/dist` (348.53 kB JS, 33.08 kB CSS) and `dist/worker.js` (100.6 kB) |
| End-to-end API, Security & SEO suite | `node scripts/smoke-test.mjs` | **68 passed, 0 failed** | Covers auth, IDOR/role checks, CSRF origin check, session rotation/revocation, CV builder apply, language matching, alerts, job reports, audit logs, account export/delete, `robots.txt`, `sitemap.xml`, `noindex`, canonical + `JobPosting` JSON-LD |
| Root dependency audit | `npm audit` | **0 vulnerabilities** | Clean |
| UI dependency audit | `cd ui && npm audit` | **28 dev/build advisories** | 9 moderate, 19 high, 0 critical (build tooling only) |

---

## 3. Manual WCAG 2.2 AA & Mobile Verification Checklist

Human testers should verify the following on mobile (360px width) and desktop with keyboard-only navigation and a screen reader (NVDA / VoiceOver / TalkBack):

- [ ] **Skip Link & Landmarks:** Press `Tab` on page load → "Skip to main content" link becomes visible and moves focus to `#main-content`.
- [ ] **Keyboard Navigation:** All nav links, filter pills, job cards, CV builder Add/Remove buttons, Report Listing form, and Data & Privacy controls are reachable via `Tab` / `Shift+Tab` with visible focus rings.
- [ ] **Form Labels & Errors:** Every input has an explicit visible label; error banners use `role="alert"` and descriptive plain-language messages.
- [ ] **Color Contrast:** Deep Teal (`#23535B`) on white, white on Deep Teal, and Warm Peach (`#F2A388`) with `#1E464E` text meet >= 4.5:1 contrast.
- [ ] **Mobile Responsiveness:** Browse `/`, `/jobs`, `/jobs/:id`, `/profile`, `/dashboard`, and `/admin` at `360px` width without horizontal overflow.
- [ ] **Print-to-PDF CV:** Click **Download / Print PDF** on `/profile` and confirm only `.cv-print-sheet` appears in print preview.
- [ ] **Low-Bandwidth Check:** Test `/jobs` under Chrome DevTools "Slow 3G" throttling; verify skeleton loaders appear and filter changes remain responsive.
