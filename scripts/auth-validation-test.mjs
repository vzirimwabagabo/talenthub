import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from '../worker/api.js';

async function tryRegistration(body) {
  const env = {
    AUTH_RATE_LIMITER: {
      idFromName: () => 'test-key',
      get: () => ({ fetch: async () => Response.json({ allowed: true }) }),
    },
    DB: {
      prepare() {
        throw new Error('Invalid input must be rejected before any database access.');
      },
    },
  };
  const request = new Request('https://talenthub.test/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://talenthub.test' },
    body: JSON.stringify(body),
  });
  return register({ request, env });
}

test('rejects empty registration before database access', async () => {
  const response = await tryRegistration({});
  assert.equal(response.status, 400);
});

test('rejects malformed email before database access', async () => {
  const response = await tryRegistration({ name: 'QA Probe', email: 'not-an-email', password: 'long-enough-password-123' });
  assert.equal(response.status, 400);
});

test('rejects passwords below 15 characters before database access', async () => {
  const response = await tryRegistration({ name: 'QA Probe', email: 'qa@example.invalid', password: '12345678901234' });
  assert.equal(response.status, 400);
});

test('rejects passwords above 200 characters before database access', async () => {
  const response = await tryRegistration({ name: 'QA Probe', email: 'qa@example.invalid', password: 'x'.repeat(201) });
  assert.equal(response.status, 400);
});

test('rejects XSS/SQLi-shaped invalid signup data without reflecting the probe', async () => {
  const response = await tryRegistration({
    name: "<script>alert(1)</script> ' OR '1'='1 😀",
    email: "' OR '1'='1",
    password: 'long-enough-password-123',
  });
  assert.equal(response.status, 400);
  const text = await response.text();
  assert.doesNotMatch(text, /<script>|' OR '1'='1/);
});
