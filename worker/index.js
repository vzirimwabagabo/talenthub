import * as api from './api.js';
import { getUser, isSameOrigin } from './auth.js';
import { ensureSchema } from './db.js';
import { refreshJobs } from './ingest.js';
import { fail, withSecurityHeaders } from './util.js';
export { AuthRateLimiter } from './rate-limit.js';

const ROUTES = [
  ['GET', '/api/health', api.health],
  ['GET', '/api/stats', api.stats],

  ['GET', '/api/jobs', api.listJobs],
  ['GET', '/api/jobs/filters', api.jobFilters],
  ['GET', '/api/jobs/recommended', api.recommendedJobs],
  ['GET', '/api/jobs/:id', api.getJob],
  ['POST', '/api/jobs/:id/apply', api.applyToJob],
  ['POST', '/api/jobs/:id/save', api.saveJob],
  ['DELETE', '/api/jobs/:id/save', api.unsaveJob],
  ['POST', '/api/jobs/:id/report', api.reportJob],

  ['POST', '/api/auth/register', api.register],
  ['POST', '/api/auth/login', api.login],
  ['POST', '/api/auth/logout', api.logout],
  ['GET', '/api/auth/me', api.me],
  ['PATCH', '/api/profile', api.updateProfile],
  ['POST', '/api/auth/password', api.changePassword],
  ['GET', '/api/account/export', api.exportAccount],
  ['DELETE', '/api/account', api.deleteAccount],

  ['GET', '/api/applications', api.myApplications],
  ['POST', '/api/applications/:id/withdraw', api.withdrawApplication],
  ['GET', '/api/saved', api.savedJobs],
  ['GET', '/api/alerts', api.listAlerts],
  ['POST', '/api/alerts', api.createAlert],
  ['POST', '/api/alerts/:id/ack', api.ackAlert],
  ['DELETE', '/api/alerts/:id', api.deleteAlert],

  ['GET', '/api/admin/overview', api.adminOverview],
  ['GET', '/api/admin/jobs', api.adminJobs],
  ['POST', '/api/admin/jobs', api.adminCreateJob],
  ['PATCH', '/api/admin/jobs/:id', api.adminUpdateJob],
  ['POST', '/api/admin/refresh', api.adminRefresh],
  ['GET', '/api/admin/applications', api.adminApplications],
  ['PATCH', '/api/admin/applications/:id', api.adminUpdateApplication],
  ['GET', '/api/admin/reports', api.adminReports],
  ['PATCH', '/api/admin/reports/:id', api.adminUpdateReport],
  ['GET', '/api/admin/audit', api.adminAuditLogs],
  ['GET', '/api/admin/users', api.adminUsers],
  ['PATCH', '/api/admin/users/:id', api.adminUpdateUser],
  ['DELETE', '/api/admin/users/:id', api.adminDeleteUser],
];

const compiled = ROUTES.map(([method, path, handler]) => ({
  method,
  parts: path.split('/').filter(Boolean),
  handler,
}));

function matchRoute(method, pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  for (const route of compiled) {
    if (route.method !== method || route.parts.length !== parts.length) continue;

    const params = {};
    let matched = true;

    for (let index = 0; index < parts.length; index += 1) {
      const expected = route.parts[index];
      const actual = parts[index];

      if (expected.startsWith(':')) {
        try {
          params[expected.slice(1)] = decodeURIComponent(actual);
        } catch {
          matched = false;
          break;
        }
      } else if (expected !== actual) {
        matched = false;
        break;
      }
    }

    if (matched) return { route, params };
  }

  return null;
}

function escapeHtmlAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildRobotsTxt(origin) {
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /jobs',
    'Disallow: /api/',
    'Disallow: /dashboard',
    'Disallow: /profile',
    'Disallow: /saved',
    'Disallow: /admin',
    'Disallow: /login',
    'Disallow: /register',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

async function buildSitemapXml(env, origin) {
  await ensureSchema(env);
  const rows = await env.DB.prepare(
    `SELECT id, COALESCE(updated_at, posted_at, created_at) AS lastmod
     FROM jobs WHERE is_active = 1 AND (expires_at IS NULL OR datetime(expires_at) >= datetime('now'))
     ORDER BY COALESCE(posted_at, created_at) DESC LIMIT 1000`
  ).all();

  const urls = [
    `<url><loc>${escapeXml(`${origin}/`)}</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${escapeXml(`${origin}/jobs`)}</loc><changefreq>hourly</changefreq><priority>0.9</priority></url>`,
  ];
  for (const row of rows.results || []) {
    const loc = `${origin}/jobs/${encodeURIComponent(row.id)}`;
    const lastmod = row.lastmod ? `<lastmod>${escapeXml(String(row.lastmod).slice(0, 10))}</lastmod>` : '';
    urls.push(`<url><loc>${escapeXml(loc)}</loc>${lastmod}<changefreq>daily</changefreq><priority>0.7</priority></url>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

const PRIVATE_PREFIXES = ['/dashboard', '/profile', '/saved', '/admin', '/login', '/register'];

async function injectSeoHead(html, url, env) {
  const path = url.pathname;
  const origin = url.origin;
  let headExtra = '';
  let titleOverride = '';
  let descOverride = '';

  if (PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    headExtra += '<meta name="robots" content="noindex, nofollow" />\n';
  } else if (path === '/' || path === '/jobs') {
    headExtra += `<link rel="canonical" href="${escapeHtmlAttr(`${origin}${path}`)}" />\n`;
  } else if (path.startsWith('/jobs/')) {
    const rawJobId = decodeURIComponent(path.slice('/jobs/'.length));
    const jobId = rawJobId.replace(/^(https?):\/([^/])/, '$1://$2').replace(/:(https?):\/([^/])/, ':$1://$2');
    try {
      await ensureSchema(env);
      const job = await env.DB.prepare(`SELECT * FROM jobs WHERE id = ?`).bind(jobId).first();
      const isExpired = Boolean(job?.expires_at && Date.parse(job.expires_at) < Date.now());
      if (job && job.is_active && !isExpired) {
        const canonical = `${origin}/jobs/${encodeURIComponent(job.id)}`;
        titleOverride = `${job.title} at ${job.company} — TalentHub`;
        descOverride = String(job.description || `${job.title} at ${job.company} (${job.location || 'Remote'})`)
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 160);
        headExtra += `<link rel="canonical" href="${escapeHtmlAttr(canonical)}" />\n`;

        // Use only the source's original publication date and full description.
        if (job.title && job.company && job.description && job.posted_at) {
          const ld = {
            '@context': 'https://schema.org/',
            '@type': 'JobPosting',
            title: job.title,
            description: String(job.description),
            datePosted: String(job.posted_at).slice(0, 10),
            validThrough: job.expires_at ? String(job.expires_at).slice(0, 10) : undefined,
            hiringOrganization: {
              '@type': 'Organization',
              name: job.company,
            },
            employmentType: job.employment_type || undefined,
            ...(job.work_mode === 'remote' || job.remote
              ? { jobLocationType: 'TELECOMMUTE' }
              : {
                  jobLocation: {
                    '@type': 'Place',
                    address: {
                      '@type': 'PostalAddress',
                      addressLocality: job.location || 'Kigali',
                      addressCountry: job.country || 'RW',
                    },
                  },
                }),
          };
          const jsonLd = JSON.stringify(ld).replace(/</g, '\\u003c');
          headExtra += `<script type="application/ld+json">${jsonLd}</script>\n`;
        }
      } else {
        headExtra += '<meta name="robots" content="noindex, nofollow" />\n';
      }
    } catch {
      headExtra += '<meta name="robots" content="noindex" />\n';
    }
  }

  let out = html;
  if (titleOverride) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(titleOverride)}</title>`);
  }
  if (descOverride) {
    out = out.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtmlAttr(descOverride)}" />`
    );
  }
  if (headExtra) {
    out = out.replace('</head>', `${headExtra}</head>`);
  }
  return out;
}

async function serveAsset(request, env, url) {
  const response = await env.ASSETS.fetch(request);
  const isSpaFallback = response.status === 404 && !url.pathname.includes('.');
  const targetResponse = isSpaFallback
    ? await env.ASSETS.fetch(new Request(new URL('/', request.url), request))
    : response;

  const isHtml = (targetResponse.headers.get('content-type') || '').includes('text/html');
  if (!isHtml) return withSecurityHeaders(targetResponse, false, request.url);

  const html = await targetResponse.text();
  const updatedHtml = await injectSeoHead(html, url, env);
  const headers = new Headers(targetResponse.headers);
  headers.delete('content-length');
  if (PRIVATE_PREFIXES.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))) {
    headers.set('x-robots-tag', 'noindex, nofollow');
    headers.set('cache-control', 'no-store');
  }
  return withSecurityHeaders(
    new Response(updatedHtml, { status: isSpaFallback ? 200 : targetResponse.status, headers }),
    true,
    request.url
  );
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      if (request.method === 'OPTIONS') {
        return withSecurityHeaders(new Response(null, { status: 204 }), false, request.url);
      }

      if (request.method !== 'GET' && request.method !== 'HEAD' && !isSameOrigin(request)) {
        return withSecurityHeaders(fail(403, 'Cross-origin request blocked.'), false, request.url);
      }

      try {
        await ensureSchema(env);

        const matched = matchRoute(request.method, url.pathname);
        if (!matched) return withSecurityHeaders(fail(404, `No route for ${request.method} ${url.pathname}`), false, request.url);

        const user = await getUser(env, request);
        const response = await matched.route.handler({
          request,
          env,
          url,
          params: matched.params,
          user,
          ctx,
        });

        return withSecurityHeaders(response, false, request.url);
      } catch (error) {
        console.error('API error', error);
        const status = error?.status === 400 || error?.status === 413 ? error.status : 500;
        const message = status === 400 || status === 413 ? error.message : 'Something went wrong on our side. Please try again.';
        return withSecurityHeaders(fail(status, message), false, request.url);
      }
    }

    if (url.pathname === '/robots.txt') {
      return withSecurityHeaders(
        new Response(buildRobotsTxt(url.origin), {
          headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
        }),
        false,
        request.url
      );
    }

    if (url.pathname === '/sitemap.xml') {
      const xml = await buildSitemapXml(env, url.origin);
      return withSecurityHeaders(
        new Response(xml, {
          headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=1800' },
        }),
        false,
        request.url
      );
    }

    if (!env.ASSETS) return withSecurityHeaders(new Response('Not found', { status: 404 }), false, request.url);
    return serveAsset(request, env, url);
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      ensureSchema(env)
        .then(async () => {
          const auditCutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
          try {
            await env.DB.prepare('DELETE FROM audit_logs WHERE created_at < ?').bind(auditCutoff).run();
          } catch (error) {
            console.error('Scheduled audit retention cleanup failed', error?.message || error);
          }
          await refreshJobs(env);
        })
        .catch((error) => console.error('Scheduled job refresh failed', error))
    );
  },
};
