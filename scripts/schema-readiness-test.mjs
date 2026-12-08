import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ensureSchema } from '../worker/db.js';

test('current Neon schema avoids replaying full DDL on a fresh Worker isolate', async () => {
  const statements = [];
  const env = {
    DB: {
      isPostgres: true,
      prepare(sql) {
        statements.push(sql);
        return { first: async () => ({ value: '6' }) };
      },
    },
  };

  await ensureSchema(env);

  assert.equal(statements.length, 1);
  assert.match(statements[0], /SELECT value FROM meta/);
});
