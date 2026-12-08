const encoder = new TextEncoder();
const LOCAL_BLOCKLIST = new Set([
  'passwordpassword',
  'password1234567',
  'qwertyuiopasdfg',
  '123456789012345',
  'letmeinletmein1',
  'talenthub123456',
]);

function toHex(bytes) {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/**
 * Check only prospective passwords. HIBP's range API receives a five-character
 * SHA-1 prefix, never the password or its full hash. Padded responses obscure
 * the prefix further. Service failures fail closed for password creation.
 */
export async function isPasswordBlocklisted(password, fetchImpl = fetch) {
  const normalized = password.normalize('NFKC');
  const folded = normalized.toLowerCase();
  if (LOCAL_BLOCKLIST.has(folded) || folded.includes('talenthub')) return true;

  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', encoder.encode(normalized)));
  const hash = toHex(digest);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  const response = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
    headers: {
      'Add-Padding': 'true',
      'User-Agent': 'TalentHub password screening',
    },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error('Password screening service unavailable');

  const length = Number(response.headers.get('content-length') || 0);
  if (length > 100_000) throw new Error('Password screening response exceeded limit');
  const text = await response.text();
  if (text.length > 100_000) throw new Error('Password screening response exceeded limit');
  for (const line of text.split(/\r?\n/)) {
    const [candidate, count] = line.trim().split(':');
    if (candidate?.toUpperCase() === suffix && Number(count) > 0) return true;
  }
  return false;
}
