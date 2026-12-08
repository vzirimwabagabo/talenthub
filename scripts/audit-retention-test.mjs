import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminAuditLogs } from '../worker/api.js';

const sampleLogs = (count) => Array.from({ length: count }, (_, index) => ({
  id: `log-${index}`,
  actor_id: 'admin-1',
  actor_role: 'admin',
  action: 'admin.user_suspended',
  target_type: 'user',
  target_id: `user-${index}`,
  metadata_json: '{}',
  created_at: `2026-12-08T00:00:${String(59 - index).padStart(2, '0')}.000Z`,
}));

function fakeEnv(results) {
  const seen = { sql: '', binds: [] };
  return {
    seen,
    env: { DB: { prepare(sql) {
      seen.sql = sql;
      return { bind(...values) { seen.binds = values; return this; }, async all() { return { results }; } };
    } } },
  };
}

test('audit retrieval limits results to one year and paginates without skipping tied timestamps', async () => {
  const { env, seen } = fakeEnv(sampleLogs(3));
  const response = await adminAuditLogs({ env, user: { id: 'admin-1', role: 'admin' }, url: new URL('https://talenthub.test/api/admin/audit?pageSize=2') });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.match(seen.sql, /created_at >= \?/);
  assert.match(seen.sql, /ORDER BY created_at DESC, id DESC/);
  assert.equal(body.logs.length, 2);
  assert.deepEqual(body.nextCursor, { before: body.logs[1].createdAt, beforeId: body.logs[1].id });
  assert.equal(body.retentionDays, 365);
  assert.equal(seen.binds.length, 2);
  assert.equal(seen.binds[1], 3);
});

test('audit cursor binds both timestamp and ID and skips expired records', async () => {
  const { env, seen } = fakeEnv(sampleLogs(1));
  const before = '2026-12-07T23:59:00.000Z';
  const response = await adminAuditLogs({
    env,
    user: { id: 'admin-1', role: 'admin' },
    url: new URL(`https://talenthub.test/api/admin/audit?before=${encodeURIComponent(before)}&beforeId=log-2`),
  });
  assert.equal(response.status, 200);
  assert.match(seen.sql, /\(created_at, id\) < \(\?, \?\)/);
  assert.equal(seen.binds[1], before);
  assert.equal(seen.binds[2], 'log-2');
});

test('non-admins cannot query audit records', async () => {
  let databaseRead = false;
  const response = await adminAuditLogs({
    env: { DB: { prepare() { databaseRead = true; throw new Error('must reject before reading'); } } },
    user: { id: 'candidate-1', role: 'candidate' },
    url: new URL('https://talenthub.test/api/admin/audit'),
  });
  assert.equal(response.status, 403);
  assert.equal(databaseRead, false);
});
