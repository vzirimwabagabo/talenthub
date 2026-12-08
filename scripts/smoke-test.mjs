// End-to-end API verification against a running TalentHub Worker.
// Usage: node scripts/smoke-test.mjs [baseUrl]

const base = process.argv[2] || process.env.TH_BASE_URL || 'http://127.0.0.1:8787';
const adminInvite = process.env.TH_ADMIN_INVITE_CODE || '';
if (process.env.TH_ALLOW_MUTATING_TESTS !== 'true') {
  console.error(
    'Refusing to run the mutating smoke suite without explicit opt-in. Use a disposable test database and set TH_ALLOW_MUTATING_TESTS=true to proceed.'
  );
  process.exit(2);
}
const stamp = Date.now();
let passed = 0;
let failed = 0;
const failures = [];

function check(condition, label, detail) {
  if (condition) {
    passed += 1;
    console.log(`PASS ${label}`);
  } else {
    failed += 1;
    failures.push(label);
    console.log(`FAIL ${label}${detail !== undefined ? ` -- ${JSON.stringify(detail)}` : ''}`);
  }
}

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.() || [];
  const all = raw.length ? raw : [response.headers.get('set-cookie') || ''];
  for (const item of all) {
    const match = String(item).match(/th_session=([^;]+)/);
    if (match) return `th_session=${match[1]}`;
  }
  return '';
}

async function api(path, { method = 'GET', body, cookie, headers = {}, timeout = 60000 } = {}) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      accept: 'application/json',
      ...(method !== 'GET' && method !== 'HEAD' ? { origin: new URL(base).origin } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: response.status, data, cookie: cookieFrom(response) };
}

async function main() {
  console.log(`TalentHub smoke test -> ${base}\n`);

  const health = await api('/health');
  check(health.status === 200 && health.data?.ok === true, 'health endpoint responds');

  const unauth = await api('/applications');
  check(unauth.status === 401, 'signed-out application list is rejected (401)', unauth.status);

  const me = await api('/auth/me');
  check(me.status === 200 && me.data?.user === null, 'signed-out session resolves to no user');

  const jobs = await api('/jobs?pageSize=6');
  check(jobs.status === 200 && Array.isArray(jobs.data?.jobs), 'jobs list responds');
  check((jobs.data?.jobs?.length ?? 0) > 0, 'live jobs were imported into D1', jobs.data?.total);
  check((jobs.data?.total ?? 0) > 10, 'job catalogue is populated', jobs.data?.total);

  const firstJob = jobs.data.jobs[0];
  check(
    Boolean(firstJob?.title && firstJob?.company && firstJob?.applyUrl),
    'imported job has title, company and source link',
    firstJob && { title: firstJob.title, company: firstJob.company }
  );

  const filters = await api('/jobs/filters');
  check(filters.status === 200 && (filters.data?.categories?.length ?? 0) > 0, 'job filters expose categories');
  check(Array.isArray(filters.data?.workModes) && filters.data.workModes.length > 0, 'job filters expose workModes');
  check(Array.isArray(filters.data?.eligibilityTags) && filters.data.eligibilityTags.length > 0, 'job filters expose eligibilityTags');
  check(Boolean(filters.data?.refreshedAt), 'feed refresh timestamp recorded', filters.data?.refreshedAt);

  const rwandaJobs = await api('/jobs?country=Rwanda&sort=rwanda&pageSize=10');
  check(
    rwandaJobs.status === 200 &&
      (rwandaJobs.data?.jobs || []).every((j) => !j.expiresAt || Date.parse(j.expiresAt) >= Date.now()),
    'Rwanda filter responds and never returns expired jobs',
    rwandaJobs.data?.total
  );

  check(
    jobs.data.jobs.every((j) => !j.expiresAt || Date.parse(j.expiresAt) >= Date.now()),
    'public job list never returns expired deadlines'
  );

  const remoteJobs = await api('/jobs?workMode=remote&pageSize=5');
  check(remoteJobs.status === 200 && (remoteJobs.data?.total ?? 0) > 0, 'workMode=remote filter returns remote jobs', remoteJobs.data?.total);

  const onsiteJobs = await api('/jobs?workMode=onsite&pageSize=5');
  check(onsiteJobs.status === 200 && (onsiteJobs.data?.total ?? 0) > 0, 'workMode=onsite filter returns on-site jobs', onsiteJobs.data?.total);

  const noBarrierJobs = await api('/jobs?eligibility=No%20Location%20Barrier&pageSize=5');
  check(noBarrierJobs.status === 200 && (noBarrierJobs.data?.total ?? 0) > 0, 'eligibility filter returns No Location Barrier jobs', noBarrierJobs.data?.total);

  const adminEmail = `admin.${stamp}@talenthub.test`;
  const adminReg = await api('/auth/register', {
    method: 'POST',
    body: {
      name: 'Smoke Admin',
      email: adminEmail,
      password: 'SmokeTest123!Safe',
      adminInvite: adminInvite || undefined,
    },
  });
  check(adminReg.status === 201 && Boolean(adminReg.data?.user?.id), 'admin account created', adminReg.status);
  const adminCookie = adminReg.cookie;
  const adminUser = adminReg.data?.user;
  check(
    adminUser?.role === 'admin' || adminReg.data?.firstAdmin === true,
    'first account has administrator role',
    adminUser?.role
  );
  check(Boolean(adminCookie), 'session cookie issued on registration');

  const memberEmail = `member.${stamp}@talenthub.test`;
  const memberReg = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Smoke Member', email: memberEmail, password: 'SmokeTest123!Safe' },
  });
  check(
    memberReg.status === 201 && memberReg.data?.user?.role === 'candidate',
    'subsequent account is a candidate',
    memberReg.data?.user?.role
  );
  const memberCookie = memberReg.cookie;
  const memberId = memberReg.data?.user?.id;

  const duplicate = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Duplicate', email: memberEmail, password: 'SmokeTest123!Safe' },
  });
  check(duplicate.status === 409, 'duplicate email registration is rejected', duplicate.status);

  const profile = await api('/profile', {
    method: 'PATCH',
    cookie: memberCookie,
    body: {
      headline: 'Frontend developer',
      location: 'Kigali, Rwanda',
      skills: 'React, TypeScript',
      languages: 'English, French, Kinyarwanda',
      cvData: {
        summary: 'Bilingual support and frontend specialist in Kigali.',
        experience: [{ role: 'Support Specialist', company: 'TechCo', period: '2024 - Present', details: 'Helped users.' }],
        education: [{ degree: 'BSc Computer Science', school: 'UR', year: '2023' }],
        certifications: ['Google IT Support'],
      },
      bio: 'Smoke test profile.',
    },
  });
  check(
    profile.status === 200 &&
      profile.data?.user?.headline === 'Frontend developer' &&
      profile.data?.user?.hasBuiltCv === true &&
      profile.data?.user?.languages?.includes('French'),
    'member can update profile, languages, and built-in CV',
    profile.status
  );

  const rec = await api('/jobs/recommended', { cookie: memberCookie });
  check(
    rec.status === 200 && rec.data?.profileReady === true && Array.isArray(rec.data?.jobs),
    'recommended jobs endpoint matches candidate languages and skills',
    rec.data?.jobs?.length
  );

  const createdAlert = await api('/alerts', {
    method: 'POST',
    cookie: memberCookie,
    body: { name: 'Rwanda Jobs', query: { country: 'Rwanda' } },
  });
  check(createdAlert.status === 201 && Boolean(createdAlert.data?.alert?.id), 'member can create a saved job alert', createdAlert.status);
  const alertId = createdAlert.data?.alert?.id;

  const alertsList = await api('/alerts', { cookie: memberCookie });
  check(
    alertsList.status === 200 && alertsList.data?.alerts?.some((a) => a.id === alertId && a.matchCount > 0),
    'saved job alert reports live match count',
    alertsList.data?.alerts?.[0]?.matchCount
  );

  const ack = await api(`/alerts/${encodeURIComponent(alertId)}/ack`, { method: 'POST', cookie: memberCookie });
  check(ack.status === 200 && ack.data?.ok === true, 'member can acknowledge a job alert');

  const delAlert = await api(`/alerts/${encodeURIComponent(alertId)}`, { method: 'DELETE', cookie: memberCookie });
  check(delAlert.status === 200 && delAlert.data?.ok === true, 'member can delete a job alert');

  const save = await api(`/jobs/${encodeURIComponent(firstJob.id)}/save`, {
    method: 'POST',
    cookie: memberCookie,
  });
  check(save.status === 200 && save.data?.saved === true, 'member can save a job', save.status);

  const saved = await api('/saved', { cookie: memberCookie });
  check(saved.data?.jobs?.some((job) => job.id === firstJob.id), 'saved job appears in shortlist');

  const unsave = await api(`/jobs/${encodeURIComponent(firstJob.id)}/save`, {
    method: 'DELETE',
    cookie: memberCookie,
  });
  check(unsave.status === 200 && unsave.data?.saved === false, 'member can unsave a job');

  const application = await api(`/jobs/${encodeURIComponent(firstJob.id)}/apply`, {
    method: 'POST',
    cookie: memberCookie,
    body: {
      coverLetter:
        'I am excited about this role and have the relevant experience to contribute from day one.',
      useBuiltCv: true,
      expectedSalary: 'USD 1,500 / month',
      availability: 'Immediately',
    },
  });
  check(
    application.status === 201 &&
      application.data?.application?.status === 'submitted' &&
      application.data?.application?.resumeUrl?.startsWith('talenthub://cv/'),
    'member can apply using built-in CV without external resume URL',
    application.status
  );

  const duplicateApplication = await api(`/jobs/${encodeURIComponent(firstJob.id)}/apply`, {
    method: 'POST',
    cookie: memberCookie,
    body: {
      coverLetter: 'Trying again with a different letter that is long enough to pass validation checks.',
    },
  });
  check(duplicateApplication.status === 409, 'duplicate applications are blocked', duplicateApplication.status);

  const myApps = await api('/applications', { cookie: memberCookie });
  check(
    myApps.data?.applications?.length === 1,
    'member sees their application with job details',
    myApps.data?.applications?.[0]?.job
  );

  const internal = await api('/admin/jobs', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      title: `Community Operations Lead ${stamp}`,
      company: 'TalentHub',
      description:
        'Own community programs, run employer outreach and support members through their applications every week.',
      category: 'Operations',
      location: 'Kigali or Remote',
      employmentType: 'Full time',
      salary: 'USD 900 - 1,400 / month',
      remote: true,
    },
  });
  check(internal.status === 201 && Boolean(internal.data?.job?.id), 'admin can publish an internal job', internal.status);
  const internalJob = internal.data?.job;

  const search = await api(`/jobs?q=${encodeURIComponent(`Community Operations Lead ${stamp}`)}`);
  check(search.data?.jobs?.some((job) => job.id === internalJob.id), 'internal job is searchable on the public board');

  const internalApply = await api(`/jobs/${encodeURIComponent(internalJob.id)}/apply`, {
    method: 'POST',
    cookie: memberCookie,
    body: {
      coverLetter: 'I would love to lead community operations and have run similar programs before.',
      resumeUrl: 'https://example.com/resume.pdf',
    },
  });
  check(internalApply.status === 201, 'member can apply to an internal job', internalApply.status);

  const closeJob = await api(`/admin/jobs/${encodeURIComponent(internalJob.id)}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { isActive: false },
  });
  check(closeJob.status === 200 && closeJob.data?.job?.isActive === false, 'admin can close a job', closeJob.status);

  const closedApply = await api(`/jobs/${encodeURIComponent(internalJob.id)}/apply`, {
    method: 'POST',
    cookie: memberCookie,
    body: { coverLetter: 'Attempting to apply to a closed role with a sufficiently long cover letter.' },
  });
  check(closedApply.status === 404, 'closed jobs stop accepting applications', closedApply.status);

  const expiredJobRes = await api('/admin/jobs', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      title: `Expired Deadline Role ${stamp}`,
      company: 'TalentHub',
      description: 'This role already passed its application deadline and must be hidden.',
      category: 'Operations',
      location: 'Kigali, Rwanda',
      expiresAt: '2025-01-15',
    },
  });
  const expiredJobId = expiredJobRes.data?.job?.id;
  check(expiredJobRes.status === 201 && Boolean(expiredJobId), 'admin can create job with deadline');

  const expiredSearch = await api(`/jobs?q=${encodeURIComponent(`Expired Deadline Role ${stamp}`)}`);
  check(
    !expiredSearch.data?.jobs?.some((j) => j.id === expiredJobId),
    'expired-deadline job is immediately excluded from public search'
  );

  const expiredDetail = await api(`/jobs/${encodeURIComponent(expiredJobId)}`);
  check(expiredDetail.status === 404, 'expired-deadline job returns 404 to public visitors', expiredDetail.status);

  const expiredApply = await api(`/jobs/${encodeURIComponent(expiredJobId)}/apply`, {
    method: 'POST',
    cookie: memberCookie,
    body: { coverLetter: 'Trying to apply to an expired job posting with enough characters.' },
  });
  check(expiredApply.status === 404, 'expired-deadline job blocks applications', expiredApply.status);

  const overview = await api('/admin/overview', { cookie: adminCookie });
  check(
    overview.status === 200 && overview.data?.totals?.applications >= 2,
    'admin overview counts applications',
    overview.data?.totals
  );
  check((overview.data?.recentApplications?.length ?? 0) > 0, 'admin overview lists recent applications');

  const adminApps = await api('/admin/applications', { cookie: adminCookie });
  const targetApp = adminApps.data?.applications?.find((item) => item.jobId === internalJob.id);
  check(Boolean(targetApp), 'admin pipeline shows internal applications');

  const moved = await api(`/admin/applications/${encodeURIComponent(targetApp.id)}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'interview', note: 'Great profile - scheduling a call.' },
  });
  check(
    moved.status === 200 && moved.data?.application?.status === 'interview',
    'admin can advance an application',
    moved.status
  );

  const memberView = await api('/applications', { cookie: memberCookie });
  const updated = memberView.data?.applications?.find((item) => item.id === targetApp.id);
  check(
    updated?.status === 'interview' && updated?.adminNote?.includes('scheduling'),
    'status and note reach the candidate'
  );

  const users = await api('/admin/users', { cookie: adminCookie });
  check(users.status === 200 && users.data?.users?.length >= 2, 'admin can list people', users.data?.users?.length);

  const promote = await api(`/admin/users/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { role: 'admin' },
  });
  check(promote.status === 200 && promote.data?.role === 'admin', 'admin can promote a member', promote.status);

  const demote = await api(`/admin/users/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { role: 'candidate' },
  });
  check(demote.status === 200, 'admin can demote a member', demote.status);

  const afterDemote = await api('/auth/me', { cookie: memberCookie });
  check(afterDemote.data?.user === null, 'demotion revokes stale user sessions');

  const memberRelogin = await api('/auth/login', {
    method: 'POST',
    body: { email: memberEmail, password: 'SmokeTest123!Safe' },
  });
  const activeMemberCookie = memberRelogin.cookie;
  check(Boolean(activeMemberCookie), 'demoted member can sign back in');

  const selfDemote = await api(`/admin/users/${encodeURIComponent(adminUser.id)}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { role: 'candidate' },
  });
  check(selfDemote.status === 400, 'admin cannot change their own role', selfDemote.status);

  const forbidden = await api('/admin/overview', { cookie: activeMemberCookie });
  check(forbidden.status === 403, 'non-admin cannot access admin data', forbidden.status);

  const crossOrigin = await api('/auth/login', {
    method: 'POST',
    headers: { origin: 'https://evil.example' },
    body: { email: adminEmail, password: 'SmokeTest123!Safe' },
  });
  check(crossOrigin.status === 403, 'cross-origin mutation is blocked', crossOrigin.status);

  const withoutAdmin = await api('/admin/applications', { cookie: activeMemberCookie });
  check(withoutAdmin.status === 403, 'admin pipeline is role protected');

  const withoutAdminReports = await api('/admin/reports', { cookie: activeMemberCookie });
  check(withoutAdminReports.status === 403, 'admin reports endpoint is role protected');

  const report = await api(`/jobs/${encodeURIComponent(firstJob.id)}/report`, {
    method: 'POST',
    cookie: activeMemberCookie,
    body: { reason: 'broken_link', details: 'Smoke test report verification.' },
  });
  check(report.status === 201 && Boolean(report.data?.reportId), 'member can report a suspicious/broken listing', report.status);

  const adminReports = await api('/admin/reports', { cookie: adminCookie });
  check(
    adminReports.status === 200 && adminReports.data?.reports?.some((r) => r.id === report.data?.reportId),
    'admin can list submitted job reports'
  );

  const moderate = await api(`/admin/reports/${encodeURIComponent(report.data.reportId)}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'reviewed', moderatorNote: 'Checked during smoke test.' },
  });
  check(moderate.status === 200 && moderate.data?.status === 'reviewed', 'admin can moderate a job report');

  const audit = await api('/admin/audit', { cookie: adminCookie });
  check(
    audit.status === 200 && Array.isArray(audit.data?.logs) && audit.data.logs.some((l) => l.action === 'admin.report_moderated'),
    'admin audit log records moderation actions'
  );

  const exported = await api('/account/export', { cookie: activeMemberCookie });
  check(
    exported.status === 200 && exported.data?.profile?.email === memberEmail && Array.isArray(exported.data?.applications),
    'member can export their personal data bundle'
  );

  const pwChange = await api('/auth/password', {
    method: 'POST',
    cookie: activeMemberCookie,
    body: { currentPassword: 'SmokeTest123!Safe', newPassword: 'SmokeTest456!Safe' },
  });
  check(pwChange.status === 200 && Boolean(pwChange.cookie), 'password change rotates session cookie');

  const oldPwCheck = await api('/auth/me', { cookie: activeMemberCookie });
  check(oldPwCheck.data?.user === null, 'old session is invalidated after password change');

  const rotatedCookie = pwChange.cookie;
  const deleted = await api('/account', {
    method: 'DELETE',
    cookie: rotatedCookie,
    body: { password: 'SmokeTest456!Safe' },
  });
  check(deleted.status === 200 && deleted.data?.ok === true, 'member can permanently delete their account');

  const afterDeleteMe = await api('/auth/me', { cookie: rotatedCookie });
  check(afterDeleteMe.data?.user === null, 'deleted account session is invalidated');

  const robotsRes = await fetch(`${base}/robots.txt`, { signal: AbortSignal.timeout(10000) });
  const robotsTxt = await robotsRes.text();
  check(
    robotsRes.status === 200 && robotsTxt.includes('Disallow: /admin') && robotsTxt.includes('Sitemap:'),
    'robots.txt disallows private routes and links sitemap'
  );

  const sitemapRes = await fetch(`${base}/sitemap.xml`, { signal: AbortSignal.timeout(15000) });
  const sitemapXml = await sitemapRes.text();
  check(
    sitemapRes.status === 200 && sitemapXml.includes('<urlset') && !sitemapXml.includes('/admin') && !sitemapXml.includes('/dashboard'),
    'sitemap.xml includes public URLs and excludes private pages'
  );

  const privRes = await fetch(`${base}/dashboard`, { signal: AbortSignal.timeout(10000) });
  const privHtml = await privRes.text();
  check(
    privRes.status === 200 && privHtml.includes('noindex') && privRes.headers.get('x-robots-tag')?.includes('noindex'),
    'private routes serve noindex defense-in-depth headers and meta'
  );

  const jobPageRes = await fetch(`${base}/jobs/${encodeURIComponent(firstJob.id)}`, { signal: AbortSignal.timeout(10000) });
  const jobPageHtml = await jobPageRes.text();
  check(
    jobPageRes.status === 200 && jobPageHtml.includes('rel="canonical"') && jobPageHtml.includes('"@type":"JobPosting"'),
    'public active job detail page includes canonical link and JobPosting JSON-LD'
  );

  const refresh = await api('/admin/refresh', { method: 'POST', cookie: adminCookie, timeout: 90000 });
  check(
    refresh.status === 200 && (refresh.data?.summary?.fetched ?? 0) > 0,
    'job feeds refresh on demand',
    refresh.data?.summary
  );

  const html = await fetch(`${base}/jobs`, { signal: AbortSignal.timeout(20000) });
  const body = await html.text();
  check(html.status === 200 && body.includes('TalentHub'), 'SPA shell is served for client routes', html.status);

  const missing = await api('/nope');
  check(missing.status === 404, 'unknown API routes return 404', missing.status);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log(`Failures:\n- ${failures.join('\n- ')}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Smoke test crashed:', error);
  process.exit(1);
});
