import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPasswordBlocklisted } from '../worker/password-blocklist.js';

test('rejects locally blocked common and service-name passwords without a network request', async () => {
  let requested = false;
  const fetchImpl = async () => { requested = true; throw new Error('should not fetch'); };
  assert.equal(await isPasswordBlocklisted('TalentHub-this-is-a-test-password', fetchImpl), true);
  assert.equal(await isPasswordBlocklisted('passwordpassword', fetchImpl), true);
  assert.equal(requested, false);
});

test('checks breached password using only the first five SHA-1 characters and padded response', async () => {
  let requestedUrl = '';
  let requestedHeaders;
  const fetchImpl = async (url, options) => {
    requestedUrl = String(url);
    requestedHeaders = new Headers(options.headers);
    return new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:3\r\n' + 'A'.repeat(35) + ':0', { status: 200 });
  };

  assert.equal(await isPasswordBlocklisted('password', fetchImpl), true);
  assert.equal(requestedUrl, 'https://api.pwnedpasswords.com/range/5BAA6');
  assert.equal(new URL(requestedUrl).pathname, '/range/5BAA6');
  assert.equal(requestedHeaders.get('add-padding'), 'true');
});

test('allows a password absent from the breach response', async () => {
  const fetchImpl = async () => new Response(`${'F'.repeat(35)}:0`, { status: 200 });
  assert.equal(await isPasswordBlocklisted('a-long-unique-example', fetchImpl), false);
});

test('fails closed when breach screening is unavailable or malformed', async () => {
  await assert.rejects(() => isPasswordBlocklisted('a-long-unique-example', async () => new Response('', { status: 503 })));
  await assert.rejects(() => isPasswordBlocklisted('a-long-unique-example', async () => new Response('x'.repeat(100_001), { status: 200 })));
});
