# Privacy, Data Mapping, and Legal-Readiness Matrix

> [!IMPORTANT]
> This document is a **technical and legal-readiness framework**, not legal advice or a claim of legal compliance. Items marked **Counsel / Regulator Check** require review by qualified local counsel before commercial or public-scale launch.

## 1. Data Minimization & Refugee Sensitivity

- **No sensitive status collection:** TalentHub does **not** ask for or store refugee ID numbers, UNHCR registration cards, asylum status, nationality/citizenship papers, or government IDs.
- **No inference of legal status:** Eligibility/pathway tags (`Rwanda Priority`, `No Location Barrier`, `NGO & Humanitarian`, `Entry-Level Friendly`, `Multilingual`) describe **job attributes** from public feeds, never a candidate's legal or immigration status.

## 2. Personal Data Field Map

| Field / Record | Purpose | Visibility / Recipients | Storage & Retention | Deletion & Export |
| --- | --- | --- | --- | --- |
| `users.name`, `email`, `password_hash` | Account auth & communication | Candidate + TalentHub Admins | D1 (`users`); until account deletion | Exported via `GET /api/account/export`; deleted via `DELETE /api/account` |
| `users.headline`, `bio`, `location`, `phone`, `skills`, `languages` | Profile, language/skill matching | Candidate + TalentHub Admins (when reviewing applications) | D1 (`users`); until account deletion | Exported & deleted with account |
| `users.cv_data` (JSON) | Built-in CV & PDF print | **Private to candidate** until applied (`useBuiltCv: true`) | D1 (`users`); until cleared or account deletion | Exported & deleted with account |
| `users.resume_url`, `portfolio_url`, `linkedin_url` | Optional external links | Candidate + TalentHub Admins | D1 (`users`); external host controlled by candidate | Exported & deleted with account |
| `applications` | Track job applications & review notes | Candidate + TalentHub Admins | D1 (`applications`); cascades on user deletion | Exported; deleted when account is deleted (note: if applications are forwarded to external employers in the future, external employer copies cannot be recalled automatically) |
| `saved_jobs`, `saved_searches` | Bookmarks & job alerts | Candidate only | D1; cascades on user deletion | Exported & deleted with account |
| `job_reports` | Flag suspicious/expired jobs | TalentHub Admins | D1 (`job_reports`); `user_id` set `NULL` on user deletion | Anonymized (`user_id = NULL`) on account deletion to preserve moderation integrity |
| `audit_logs` | Security & moderation accountability | TalentHub Admins | D1 (`audit_logs`); retain 90–365 days | Contains IDs & action types only (no CV/password/PII) |

## 3. Third-Party Processors & Transfers

- **Cloudflare, Inc.** (Workers, Static Assets, D1 SQLite, Observability/Logs): Hosts application compute and database globally/regionally. Subject to Cloudflare DPA and cross-border transfer terms.
- **Google Fonts** (`fonts.googleapis.com`, `fonts.gstatic.com`): Serves `Inter` and `Plus Jakarta Sans` fonts to the browser (receives standard IP/User-Agent HTTP headers). Self-hosting fonts in `ui/public/` can eliminate this third-party request if strict data residency is required.
- **External Job Boards** (Mucuruzi, Remotive, Jobicy, Arbeitnow, RemoteOK, Himalayas, WeWorkRemotely, Working Nomads, optional ReliefWeb): TalentHub **fetches public listings server-side**; candidates only interact with third-party job sites if they click the external apply/source link.

## 4. Automated Matching Assessment

- `GET /api/jobs/recommended` uses transparent deterministic keyword scoring (`Language: <X>`, `Skill: <Y>`, `Rwanda Priority`, `No Location Barrier`) — **not** opaque ML or automated rejection.
- Match reasons are displayed explicitly to candidates on `/dashboard`, and automated matching never blocks a candidate from browsing or applying to any role.

## 5. Legal-Readiness Matrix (Rwanda, Kenya, & Global)

| Domain | Jurisdiction / Official Source | Applicability Assumption | Product / Operational Action | Status |
| --- | --- | --- | --- | --- |
| **Rwanda Data Protection** | **Law No. 058/2021** of 13/10/2021 relating to the protection of personal data and privacy; Regulator: **NCSA (Data Protection and Privacy Office)** (`dpo.gov.rw`) | Operator targets candidates in Rwanda or processes their data | Data Controller registration with NCSA DPO; DPIA if scaling refugee-targeted services; cross-border transfer authorization/safeguards for Cloudflare D1 outside Rwanda; publish Rwanda-compliant Privacy Notice | **Counsel / Regulator Check** |
| **Kenya Data Protection** | **Data Protection Act, 2019** & 2021 Regulations; Regulator: **ODPC** (`odpc.go.ke`) | Platform serves or markets to candidates in Kenya / East Africa | Assess ODPC registration threshold (Data Controller/Processor); cross-border transfer proof for hosting outside Kenya; 72-hour breach notification runbook | **Counsel / Regulator Check** |
| **Data Subject Rights** | Rwanda Law No. 058/2021; Kenya DPA 2019 | Applies to all candidate accounts | Self-serve export (`GET /api/account/export`), deletion (`DELETE /api/account`), and profile correction (`PATCH /api/profile`) implemented in code | **Implemented (Technical)** |
| **Cookies & Analytics** | Rwanda Law No. 058/2021; Kenya DPA 2019; ePrivacy/GDPR (if EU/UK users) | Currently uses only strictly necessary `th_session` `HttpOnly` cookie; zero third-party analytics/tracking cookies | No cookie banner required while strictly necessary only; add consent banner before enabling any analytics or marketing cookies | **Implemented (No Tracking)** |
| **Job Alerts & Messaging** | Anti-spam & electronic communications rules | Currently alerts are **in-app only** (`/dashboard`); no outbound email/SMS provider is wired | When adding email/SMS alerts, capture explicit opt-in consent and include 1-click unsubscribe | **Operator Decision Needed** |
| **Job-Feed Licensing & Attribution** | Source Terms of Service (Remotive, Jobicy, Arbeitnow, RemoteOK, Himalayas, WeWorkRemotely, Working Nomads, Mucuruzi, ReliefWeb) | Public APIs/RSS used for aggregation with attribution + direct outbound links | Review commercial/redistribution terms of each feed before monetization; honor `robots.txt`/API attribution rules (`RemoteOK` requires follow link back, which is present) | **Operator / Counsel Check** |
| **Accessibility** | WCAG 2.2 AA (international benchmark; Rwanda NCPD / Kenya PWD Act 2003 / 2025) | Public job platform | Skip link, semantic landmarks, keyboard nav, contrast, form labels implemented; full screen-reader audit checklist in `docs/OPEN_ISSUES_AND_TEST_CHECKLIST.md` | **Partial (Manual Audit Needed)** |

## 6. Operator Decision List (Unknown Operating Facts)

Before production launch, the operator must confirm:
1. **Legal Entity & Jurisdiction:** Which registered NGO, social enterprise, or company operates TalentHub?
2. **Primary Target Countries:** Rwanda only, Rwanda + Kenya/Uganda/EAC, or global?
3. **D1 / Hosting Location:** Cloudflare D1 location hint (`ENAM`, `WEUR`, `AFR` if available) vs local data-residency requirements.
4. **Employer Data Sharing:** Will external employers ever receive candidate CVs directly through TalentHub, or do candidates apply externally via `applyUrl` while TalentHub admins review internal roles?
5. **Email / Notification Provider:** Will email alerts or password-reset emails be added (e.g. Resend/Postmark/SES), and under what DPA?
6. **Analytics:** Will privacy-friendly analytics (e.g. Cloudflare Web Analytics) be enabled?
