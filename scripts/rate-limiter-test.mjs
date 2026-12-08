import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthRateLimiter } from '../worker/rate-limit.js';

function makeDurableObject(now = 1_000) {
  let row = null;
  const calls = [];
  const sql = {
    exec(statement, ...params) {
      calls.push({ statement, params });
      if (statement.includes('CREATE TABLE')) return { one: () => undefined };
      assert.match(statement, /INSERT INTO rate_window/);
      const [newResetAt, resetCheckA, resetCheckB, resetValue] = params;
      if (!row || row.reset_at <= resetCheckA) row = { count: 1, reset_at: newResetAt };
      else row = { count: row.count + 1, reset_at: resetValue };
      return { one: () => ({ ...row }) };
    },
  };
  const limiter = new AuthRateLimiter({ storage: { sql } });
  return {
    limiter,
    calls,
    setNow(value) { now = value; },
    withClock(fn) {
      const originalNow = Date.now;
      Date.now = () => now;
      return Promise.resolve().then(fn).finally(() => { Date.now = originalNow; });
    },
  };
}

test('allows up to the threshold, then denies further requests in the window', async () => {
  const { limiter, withClock } = makeDurableObject();
  await withClock(async () => {
    const request = () => limiter.fetch(new Request('https://rate-limit.internal/take', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ limit: 2, windowMs: 60_000 }),
    }));
    assert.equal((await (await request()).json()).allowed, true);
    assert.equal((await (await request()).json()).allowed, true);
    const blocked = await request();
    assert.equal((await blocked.json()).allowed, false);
    assert.equal(blocked.status, 200);
  });
});

test('starts a new window after expiry and reports a retry delay while blocked', async () => {
  const state = makeDurableObject(1_000);
  await state.withClock(async () => {
    const request = () => state.limiter.fetch(new Request('https://rate-limit.internal/take', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ limit: 1, windowMs: 10_000 }),
    }));
    assert.equal((await (await request()).json()).allowed, true);
    const blocked = await (await request()).json();
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
    state.setNow(11_001);
    assert.equal((await (await request()).json()).allowed, true);
  });
});

test('concurrent requests cannot exceed the threshold', async () => {
  const { limiter, withClock } = makeDurableObject();
  await withClock(async () => {
    const attempts = Array.from({ length: 20 }, () => limiter.fetch(new Request('https://rate-limit.internal/take', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ limit: 5, windowMs: 60_000 }),
    })).then((response) => response.json()));
    const results = await Promise.all(attempts);
    assert.equal(results.filter((result) => result.allowed).length, 5);
    assert.equal(results.filter((result) => !result.allowed).length, 15);
  });
});

test('rejects invalid limits and unsupported methods', async () => {
  const { limiter } = makeDurableObject();
  const bad = await limiter.fetch(new Request('https://rate-limit.internal/take', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ limit: 0, windowMs: 60_000 }),
  }));
  assert.equal(bad.status, 400);
  const method = await limiter.fetch(new Request('https://rate-limit.internal/take'));
  assert.equal(method.status, 405);
});
