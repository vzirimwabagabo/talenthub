import { nowIso, parseCookies, randomBytes, toBase64Url, toHex, uuid } from './util.js';
import { mapUser } from './db.js';

const COOKIE_NAME = 'th_session';
const SESSION_DAYS = 30;
// OWASP's current PBKDF2-HMAC-SHA-256 guidance is 600,000 iterations.
const ITERATIONS_PER_PASS = 100000;
const PASSES = 6;
const encoder = new TextEncoder();

async function derive(passwordBytes, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256
  ));
}

async function cascadePbkdf2(passwordBytes, salt) {
  let output = passwordBytes;
  for (let pass = 0; pass < PASSES; pass += 1) {
    const passSalt = new Uint8Array(salt.length + 1);
    passSalt.set(salt);
    passSalt[salt.length] = pass;
    output = await derive(output, passSalt, ITERATIONS_PER_PASS);
  }
  return output;
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await cascadePbkdf2(encoder.encode(password), salt);
  return `pbkdf2c$${PASSES}x${ITERATIONS_PER_PASS}$${toHex(salt)}$${toHex(hash)}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4) return false;

  const salt = hexToBytes(parts[2]);
  if (!salt) return false;
  const expected = parts[3];
  let derived;
  if (parts[0] === 'pbkdf2c' && parts[1] === `${PASSES}x${ITERATIONS_PER_PASS}`) {
    derived = await cascadePbkdf2(encoder.encode(password), salt);
  } else if (parts[0] === 'pbkdf2') {
    const iterations = Number.parseInt(parts[1], 10);
    if (!Number.isInteger(iterations) || iterations < 10000 || iterations > ITERATIONS_PER_PASS) return false;
    derived = await derive(encoder.encode(password), salt, iterations);
  } else {
    return false;
  }
  const actual = toHex(derived);

  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i += 1) {
    diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

export function passwordHashNeedsUpgrade(stored) {
  const parts = typeof stored === 'string' ? stored.split('$') : [];
  return parts[0] !== 'pbkdf2c' || parts[1] !== `${PASSES}x${ITERATIONS_PER_PASS}`;
}

function hexToBytes(hex) {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return toHex(digest);
}

export async function createSession(env, userId) {
  const token = toBase64Url(randomBytes(32));
  const tokenHash = await hashToken(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();

  await env.DB.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`
  )
    .bind(tokenHash, userId, expires)
    .run();

  return token;
}

export function sessionCookie(request, token) {
  const secure = new URL(request.url).protocol === 'https:';
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
}

export function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === 'https:';
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

export async function destroySession(env, request) {
  const token = parseCookies(request.headers.get('cookie') || '')[COOKIE_NAME];
  if (!token) return;
  const tokenHash = await hashToken(token);
  await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
}

export async function destroyAllUserSessions(env, userId) {
  await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(userId).run();
}

export async function getUser(env, request) {
  const token = parseCookies(request.headers.get('cookie') || '')[COOKIE_NAME];
  if (!token) return null;

  const tokenHash = await hashToken(token);
  const row = await env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.is_active = 1`
  )
    .bind(tokenHash, nowIso())
    .first();

  return mapUser(row);
}

// Cookie-authenticated mutations need a verifiable same-origin signal. Origin is
// preferred; older clients may send Referer. Missing or malformed signals fail closed.
export function isSameOrigin(request) {
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const source = origin || referer;
  if (!source) return request.headers.get('sec-fetch-site') === 'same-origin';
  try {
    return new URL(source).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function newId() {
  return uuid();
}
