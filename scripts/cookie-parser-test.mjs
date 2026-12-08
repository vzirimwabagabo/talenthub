import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCookies } from '../worker/util.js';

test('parses valid encoded cookie values', () => {
  assert.deepEqual(parseCookies('theme=light; note=hello%20world'), {
    theme: 'light',
    note: 'hello world',
  });
});

test('keeps malformed cookie encoding as raw data instead of throwing', () => {
  assert.deepEqual(parseCookies('th_session=%ZZ'), { th_session: '%ZZ' });
});

test('ignores malformed cookie parts without a key/value separator', () => {
  assert.deepEqual(parseCookies('broken; th_session=token'), { th_session: 'token' });
});
