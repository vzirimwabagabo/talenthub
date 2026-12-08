// Safe production probes: no valid credentials, no created accounts, and no
// successful mutations. Use only against a TalentHub environment you control.
const base = (process.argv[2] || process.env.TH_BASE_URL || 'https://talent-hub.vzirimwabagabo0.workers.dev').replace(/\/$/, '');
let passed = 0;
let failed = 0;
const slow = [];

async function request(path, options = {}) {
  const started = performance.now();
  const response = await fetch(`${base}${path}`, {
    ...options,
    redirect: 'manual',
    signal: AbortSignal.timeout(12_000),
  });
  const elapsed = Math.round(performance.now() - started);
  if (elapsed > 2000) slow.push({ path, elapsed });
  return { response, text: await response.text() };
}

function check(ok, label, detail = '') {
  if (ok) { passed += 1; console.log(`PASS ${label}${detail ? ` — ${detail}` : ''}`); }
  else { failed += 1; console.log(`FAIL ${label}${detail ? ` — ${detail}` : ''}`); }
}

async function main() {
  console.log(`TalentHub safe penetration probes -> ${base}\n`);
  const home = await request('/');
  check(home.response.status === 200 && home.text.includes('TalentHub'), 'home route is served');

  const adminPage = await request('/admin');
  check(adminPage.response.status === 200 && adminPage.text.includes('TalentHub'), '/admin route loads the app shell');
  check(Boolean(adminPage.response.headers.get('content-security-policy')), '/admin response includes Content-Security-Policy');
  const privacyPage = await request('/privacy');
  check(privacyPage.response.status === 200 && privacyPage.text.includes('TalentHub'), '/privacy route loads the app shell');

  const privateRoutes = [
    '/api/admin/overview', '/api/admin/jobs', '/api/admin/applications',
    '/api/admin/reports', '/api/admin/audit', '/api/admin/users',
    '/api/applications', '/api/saved', '/api/alerts', '/api/account/export',
  ];
  for (const path of privateRoutes) {
    const result = await request(path);
    check(result.response.status === 401, `anonymous access denied for ${path}`, String(result.response.status));
  }

  const badCookie = await request('/api/admin/audit', { headers: { cookie: 'th_session=invalid-session-probe' } });
  check(badCookie.response.status === 401, 'invalid session cookie cannot access audit records');

  const crossOrigin = await request('/api/auth/login', {
    method: 'POST',
    headers: { origin: 'https://probe.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'qa@example.invalid', password: 'not-a-real-password' }),
  });
  check(crossOrigin.response.status === 403, 'cross-origin login mutation rejected');

  const malformed = await request('/api/auth/login', {
    method: 'POST',
    headers: { origin: new URL(base).origin, 'content-type': 'application/json' },
    body: '{"email":',
  });
  check(malformed.response.status === 400, 'malformed login JSON rejected');

  const oversized = await request('/api/auth/register', {
    method: 'POST',
    headers: { origin: new URL(base).origin, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'QA Probe', email: 'qa@example.invalid', password: 'x'.repeat(140_000) }),
  });
  check(oversized.response.status === 413, 'oversized registration body rejected', String(oversized.response.status));

  const injection = await request(`/api/jobs?q=${encodeURIComponent("' OR '1'='1")}&pageSize=5`);
  check(injection.response.status === 200, 'SQL-shaped search probe handled safely', String(injection.response.status));
  const xss = await request(`/api/jobs?q=${encodeURIComponent('<script>alert(1)</script>')}&pageSize=5`);
  check(xss.response.status === 200 && !xss.text.includes('<script>alert(1)</script>'), 'XSS-shaped search probe is not reflected as executable markup');

  console.log(`\n${passed} passed, ${failed} failed`);
  console.log(slow.length ? `Over 2s: ${slow.map((x) => `${x.path} ${x.elapsed}ms`).join(', ')}` : 'No request exceeded 2s.');
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Safe probes failed to complete: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
