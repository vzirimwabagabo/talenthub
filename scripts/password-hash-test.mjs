import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { test } from 'node:test';
import { hashPassword, passwordHashNeedsUpgrade, verifyPassword } from '../worker/auth.js';
import { randomBytes, toHex } from '../worker/util.js';

test('six sequential 100,000-iteration PBKDF2-SHA256 passes create and verify a hash', async () => {
  const password = 'TalentHub-QA-long-password-2026';
  const encoded = await hashPassword(password);
  assert.match(encoded, /^pbkdf2c\$6x100000\$[a-f0-9]{32}\$[a-f0-9]{64}$/);
  assert.equal(await verifyPassword(password, encoded), true);
  assert.equal(await verifyPassword(`${password}-wrong`, encoded), false);
  assert.equal(passwordHashNeedsUpgrade(encoded), false);
});

test('verifies supported legacy PBKDF2 hashes and flags them for upgrade', async () => {
  const password = 'Legacy-TalentHub-password';
  const salt = randomBytes(16);
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await webcrypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:100000,hash:'SHA-256'},key,256);
  const legacy = `pbkdf2$100000$${toHex(salt)}$${toHex(bits)}`;
  assert.equal(await verifyPassword(password, legacy), true);
  assert.equal(await verifyPassword(`${password}x`, legacy), false);
  assert.equal(passwordHashNeedsUpgrade(legacy), true);
});
