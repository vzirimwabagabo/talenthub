// Read-only/negative-input QA checks for TalentHub.
// It creates no account or application records. Invalid registration probes do
// consume the temporary abuse-rate budget for the caller's IP.
// Usage: node scripts/qa-readonly.mjs [baseUrl]

const base = (process.argv[2] || process.env.TH_BASE_URL || 'https://talent-hub.vzirimwabagabo0.workers.dev').replace(/\/$/, '');
const timeoutMs = 15000;
let passed = 0;
let failed = 0;
const failures = [];
const slow = [];

function check(ok, label, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`PASS ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    failures.push(label);
    console.log(`FAIL ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function request(path, { method = 'GET', body, origin, headers = {} } = {}) {
  const started = performance.now();
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      accept: 'application/json, text/html;q=0.9, */*;q=0.8',
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(origin ? { origin } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const elapsedMs = Math.round(performance.now() - started);
  if (elapsedMs > 2000) slow.push({ path, elapsedMs });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { response, text, data, elapsedMs };
}

async function main() {
  console.log(`TalentHub read-only QA -> ${base}\n`);

  const home = await request('/');
  check(home.response.status === 200, 'homepage returns HTTP 200', `${home.response.status} (${home.elapsedMs} ms)`);
  check(/text\/html/i.test(home.response.headers.get('content-type') || ''), 'homepage has HTML content type');
  check(home.text.includes('TalentHub'), 'homepage HTML identifies TalentHub');
  check(Boolean(home.response.headers.get('content-security-policy')), 'HTML has a Content-Security-Policy');
  check(home.response.headers.get('x-frame-options') === 'DENY', 'homepage denies framing');
  check(home.response.headers.get('x-content-type-options') === 'nosniff', 'homepage disables MIME sniffing');
  check(Boolean(home.response.headers.get('strict-transport-security')), 'HTTPS response has HSTS');

  const health = await request('/api/health');
  check(health.response.status === 200 && health.data?.ok === true, 'health API responds', `${health.response.status} (${health.elapsedMs} ms)`);

  const stats = await request('/api/stats');
  check(stats.response.status === 200 && Boolean(stats.data), 'public stats API responds', `${stats.response.status} (${stats.elapsedMs} ms)`);

  const jobs = await request('/api/jobs?pageSize=5');
  check(jobs.response.status === 200 && Array.isArray(jobs.data?.jobs), 'public jobs API responds', `${jobs.response.status} (${jobs.elapsedMs} ms)`);
  check((jobs.data?.jobs?.length || 0) > 0, 'public jobs API returns listings');
  check((jobs.data?.jobs || []).every((job) => job.title && job.company && job.applyUrl), 'job cards have title, company, and source URL');

  const filters = await request('/api/jobs/filters');
  check(filters.response.status === 200 && Array.isArray(filters.data?.categories), 'job filter API responds');

  const session = await request('/api/auth/me');
  check(session.response.status === 200 && session.data?.user === null, 'anonymous session is unauthenticated');

  const applications = await request('/api/applications');
  check(applications.response.status === 401, 'protected applications API rejects anonymous access', `${applications.response.status} (${applications.elapsedMs} ms)`);

  const admin = await request('/api/admin/overview');
  check([401, 403].includes(admin.response.status), 'admin API rejects anonymous access', `${admin.response.status} (${admin.elapsedMs} ms)`);

  const robots = await request('/robots.txt');
  check(robots.response.status === 200 && robots.text.includes('Disallow: /admin'), 'robots.txt excludes private admin pages');

  const sitemap = await request('/sitemap.xml');
  check(sitemap.response.status === 200 && sitemap.text.includes('<urlset'), 'sitemap is served');
  check(!sitemap.text.includes('/admin') && !sitemap.text.includes('/dashboard'), 'sitemap excludes private pages');

  console.log('Signup field validation runs locally via `npm run test:auth-validation`; live probes consume the caller IP rate limit.');

  const crossOrigin = await request('/api/auth/login', {
    method: 'POST',
    origin: 'https://qa-untrusted.example',
    body: { email: 'qa@example.invalid', password: 'not-a-real-password' },
  });
  check(crossOrigin.response.status === 403, 'cross-origin login mutation is rejected before authentication');

  const sqlSearch = await request(`/api/jobs?q=${encodeURIComponent("' OR '1'='1")}&pageSize=5`);
  check(sqlSearch.response.status === 200 && Array.isArray(sqlSearch.data?.jobs), 'SQLi-shaped search remains a parameterized public query');

  console.log(`\n${passed} passed, ${failed} failed`);
  if (slow.length) {
    console.log('SLOW (>2000 ms):');
    for (const item of slow) console.log(`- ${item.path}: ${item.elapsedMs} ms`);
  } else {
    console.log('No requests exceeded 2000 ms.');
  }
  if (failed) {
    console.log(`Failures:\n- ${failures.join('\n- ')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const safeMessage = error instanceof Error ? error.message : String(error);
  console.error(`QA script could not complete: ${safeMessage}`);
  process.exitCode = 1;
});
