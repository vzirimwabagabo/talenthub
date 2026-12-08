// Strong, shared rate limiting for security-sensitive Worker routes.
// Each identity gets its own Durable Object, so counters are serialized and
// persist across Worker isolates and Cloudflare locations.
export class AuthRateLimiter {
  constructor(ctx) {
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS rate_window (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        count INTEGER NOT NULL,
        reset_at INTEGER NOT NULL
      )
    `);
  }

  async fetch(request) {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    let input;
    try {
      input = await request.json();
    } catch {
      return Response.json({ error: 'Invalid request.' }, { status: 400 });
    }

    const limit = Number(input?.limit);
    const windowMs = Number(input?.windowMs);
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000 ||
        !Number.isInteger(windowMs) || windowMs < 1000 || windowMs > 86_400_000) {
      return Response.json({ error: 'Invalid rate limit.' }, { status: 400 });
    }

    const now = Date.now();
    const resetAt = now + windowMs;
    const row = this.sql.exec(
      `INSERT INTO rate_window (id, count, reset_at) VALUES (1, 1, ?)
       ON CONFLICT(id) DO UPDATE SET
         count = CASE WHEN rate_window.reset_at <= ? THEN 1 ELSE rate_window.count + 1 END,
         reset_at = CASE WHEN rate_window.reset_at <= ? THEN ? ELSE rate_window.reset_at END
       RETURNING count, reset_at`,
      resetAt,
      now,
      now,
      resetAt
    ).one();

    const allowed = Number(row.count) <= limit;
    return Response.json({
      allowed,
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((Number(row.reset_at) - now) / 1000)),
    });
  }
}

export async function consumeRateLimit(env, scope, identity, limit, windowMs) {
  if (!env.AUTH_RATE_LIMITER) {
    throw new Error('AUTH_RATE_LIMITER Durable Object binding is missing.');
  }

  const material = new TextEncoder().encode(`${scope}:${identity}`);
  const digest = await crypto.subtle.digest('SHA-256', material);
  const key = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const id = env.AUTH_RATE_LIMITER.idFromName(key);
  const response = await env.AUTH_RATE_LIMITER.get(id).fetch('https://rate-limit.internal/take', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ limit, windowMs }),
  });
  if (!response.ok) throw new Error(`Rate limiter returned HTTP ${response.status}.`);
  const result = await response.json();
  return result.allowed === true;
}
