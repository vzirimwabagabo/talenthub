import {
  clearSessionCookie,
  createSession,
  destroyAllUserSessions,
  destroySession,
  hashPassword,
  passwordHashNeedsUpgrade,
  sessionCookie,
  verifyPassword,
} from './auth.js';
import { getMeta, mapUser, parseTags, setMeta } from './db.js';
import { normalizeDeadline } from './feeds.js';
import { refreshJobs } from './ingest.js';
import { consumeRateLimit } from './rate-limit.js';
import { isPasswordBlocklisted } from './password-blocklist.js';
import {
  clampInt,
  escapeLike,
  fail,
  isHttpUrl,
  json,
  nowIso,
  readString,
  uuid,
} from './util.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const APPLICATION_STATUSES = ['submitted', 'reviewing', 'interview', 'offer', 'rejected', 'withdrawn'];
const REPORT_REASONS = ['expired', 'scam_or_fee', 'broken_link', 'misleading_location', 'duplicate', 'other'];
const REPORT_STATUSES = ['open', 'reviewed', 'resolved', 'dismissed'];
const MAX_JSON_BODY_BYTES = 128 * 1024;
const FEED_CATALOG_REVISION = 'rwanda-sources-2026-12-08-1';

async function writeAuditLog(env, { actorId = null, actorRole = 'system', action, targetType = '', targetId = '', metadata = {} }) {
  try {
    await env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_id, actor_role, action, target_type, target_id, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(uuid(), actorId, actorRole, action, targetType, targetId, JSON.stringify(metadata || {}), nowIso())
      .run();
  } catch (err) {
    console.error('Audit log insert failed', err?.message || err);
  }
}

class RequestBodyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function jsonBody(request) {
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    throw new RequestBodyError(413, 'Request body is too large.');
  }
  if (!request.body) return {};

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_JSON_BODY_BYTES) {
        await reader.cancel();
        throw new RequestBodyError(413, 'Request body is too large.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new RequestBodyError(400, 'Request body must contain valid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new RequestBodyError(400, 'Request body must be a JSON object.');
  }
  return body;
}

async function claimFirstAdminBootstrap(env) {
  await env.DB.prepare(
    `INSERT INTO meta (key, value) VALUES ('admin_bootstrap', 'available') ON CONFLICT(key) DO NOTHING`
  ).run();
  const claim = uuid();
  const result = await env.DB.prepare(
    `UPDATE meta SET value = ? WHERE key = 'admin_bootstrap' AND value = 'available' RETURNING value`
  ).bind(`claimed:${claim}`).first();
  return result ? claim : null;
}

async function finishAdminBootstrap(env, claim, consumed) {
  if (!claim) return;
  await env.DB.prepare(
    `UPDATE meta SET value = ? WHERE key = 'admin_bootstrap' AND value = ?`
  ).bind(consumed ? 'consumed' : 'available', `claimed:${claim}`).run();
}

function clientIp(request) {
  return request.headers.get('cf-connecting-ip') || 'local';
}

function serializeJob(row) {
  if (!row) return null;
  const workMode = row.work_mode || (row.remote ? 'remote' : 'onsite');
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    companyLogo: row.company_logo || null,
    location: row.location || 'Location not specified',
    country: row.country || '',
    workMode,
    remote: workMode === 'remote' || Boolean(row.remote),
    category: row.category || 'General',
    employmentType: row.employment_type || null,
    salary: row.salary || '',
    description: row.description || '',
    applyUrl: row.apply_url || null,
    tags: parseTags(row.tags),
    refugeeTags: parseTags(row.refugee_tags),
    source: row.source,
    sourceName: row.source_name || row.source,
    sourceType: row.source_type || 'aggregator',
    sourceVerifiedAt: row.source_verified_at || null,
    eligibleCountries: parseTags(row.eligible_countries),
    eligibilityNote: row.eligibility_note || '',
    postedAt: row.posted_at || null,
    expiresAt: row.expires_at || null,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

function serializeApplication(row) {
  return {
    id: row.id,
    jobId: row.job_id,
    status: row.status,
    coverLetter: row.cover_letter,
    resumeUrl: row.resume_url,
    expectedSalary: row.expected_salary,
    availability: row.availability,
    adminNote: row.admin_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    job: row.job_title
      ? {
          id: row.job_id,
          title: row.job_title,
          company: row.job_company,
          location: row.job_location,
          isActive: Boolean(row.job_active),
          source: row.job_source,
          applyUrl: row.job_apply_url,
        }
      : undefined,
    applicant: row.user_name
      ? { id: row.user_id, name: row.user_name, email: row.user_email, headline: row.user_headline }
      : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Public                                                             */
/* ------------------------------------------------------------------ */

const ACTIVE_NOT_EXPIRED = `is_active = 1
  AND (expires_at IS NULL OR datetime(expires_at) >= datetime('now'))
  AND (source = 'internal' OR (
    source_verified_at IS NOT NULL AND datetime(source_verified_at) >= datetime('now', '-3 days')
    AND (expires_at IS NOT NULL OR datetime(COALESCE(posted_at, created_at)) >= datetime('now', '-30 days'))
  ))`;

export async function health({ env }) {
  const [jobsRow, lastIngest] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE ${ACTIVE_NOT_EXPIRED}`).first().catch(() => null),
    getMeta(env, 'last_ingest').catch(() => null),
  ]);
  let lastIngestAt = null;
  let feedErrors = 0;
  if (lastIngest) {
    try {
      const parsed = JSON.parse(lastIngest);
      lastIngestAt = parsed.at || null;
      feedErrors = Array.isArray(parsed.errors) ? parsed.errors.length : 0;
    } catch {
      lastIngestAt = null;
    }
  }
  const staleFeed = lastIngestAt ? Date.now() - Date.parse(lastIngestAt) > 6 * 60 * 60 * 1000 : true;
  return json({
    ok: true,
    service: 'talent-hub',
    time: nowIso(),
    activeJobs: Number(jobsRow?.c || 0),
    lastIngestAt,
    feedErrors,
    staleFeed,
  });
}

export async function stats({ env }) {
  const [jobs, companies, applications, candidates] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE ${ACTIVE_NOT_EXPIRED}`).first(),
    env.DB.prepare(`SELECT COUNT(DISTINCT company) AS c FROM jobs WHERE ${ACTIVE_NOT_EXPIRED}`).first(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM applications`).first(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'candidate'`).first(),
  ]);

  return json({
    activeJobs: Number(jobs?.c || 0),
    companies: Number(companies?.c || 0),
    applications: Number(applications?.c || 0),
    candidates: Number(candidates?.c || 0),
  });
}

function buildJobFilterClause({ q, location, remote, workMode, country, eligibility, eligibleFrom, postedWithin, category, type, source }) {
  const clauses = [ACTIVE_NOT_EXPIRED];
  const binds = [];

  if (q) {
    clauses.push(`search_text LIKE ? ESCAPE '\\'`);
    binds.push(`%${escapeLike(q.toLowerCase())}%`);
  }
  if (location) {
    clauses.push(`(location LIKE ? ESCAPE '\\' OR country LIKE ? ESCAPE '\\')`);
    binds.push(`%${escapeLike(location)}%`, `%${escapeLike(location)}%`);
  }
  if (workMode && ['remote', 'hybrid', 'onsite'].includes(workMode)) {
    clauses.push('work_mode = ?');
    binds.push(workMode);
  } else if (remote) {
    clauses.push(`(remote = 1 OR work_mode = 'remote')`);
  }
  if (country) {
    clauses.push(`(country LIKE ? ESCAPE '\\' OR location LIKE ? ESCAPE '\\')`);
    binds.push(`%${escapeLike(country)}%`, `%${escapeLike(country)}%`);
  }
  if (eligibility) {
    clauses.push(`refugee_tags LIKE ? ESCAPE '\\'`);
    binds.push(`%${escapeLike(eligibility)}%`);
  }
  if (eligibleFrom) {
    clauses.push(`eligible_countries LIKE ? ESCAPE '\\'`);
    binds.push(`%${escapeLike(eligibleFrom)}%`);
  }
  if (postedWithin === '24h') {
    clauses.push(`posted_at IS NOT NULL AND datetime(posted_at) >= datetime('now', '-1 day')`);
  } else if (postedWithin === '7d') {
    clauses.push(`posted_at IS NOT NULL AND datetime(posted_at) >= datetime('now', '-7 days')`);
  } else if (postedWithin === '30d') {
    clauses.push(`posted_at IS NOT NULL AND datetime(posted_at) >= datetime('now', '-30 days')`);
  }
  if (category) {
    clauses.push('category = ?');
    binds.push(category);
  }
  if (type) {
    clauses.push('employment_type LIKE ?');
    binds.push(`%${type}%`);
  }
  if (source) {
    clauses.push('source = ?');
    binds.push(source);
  }

  return { where: clauses.join(' AND '), binds };
}

export async function listJobs({ env, url, ctx }) {
  const q = readString(url.searchParams.get('q'), 80);
  const location = readString(url.searchParams.get('location'), 80);
  const remote = url.searchParams.get('remote') === '1';
  const workMode = readString(url.searchParams.get('workMode'), 20).toLowerCase();
  const country = readString(url.searchParams.get('country'), 60);
  const eligibility = readString(url.searchParams.get('eligibility'), 60);
  const eligibleFrom = readString(url.searchParams.get('eligibleFrom'), 60);
  const postedWithin = readString(url.searchParams.get('postedWithin'), 10);
  const category = readString(url.searchParams.get('category'), 60);
  const type = readString(url.searchParams.get('type'), 60);
  const source = readString(url.searchParams.get('source'), 30);
  const sort = url.searchParams.get('sort') || 'newest';
  const page = clampInt(url.searchParams.get('page'), 1, 1, 500);
  const pageSize = clampInt(url.searchParams.get('pageSize') ?? url.searchParams.get('limit'), 12, 1, 50);
  const offset = (page - 1) * pageSize;

  const total = await env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE ${ACTIVE_NOT_EXPIRED}`).first();
  const catalogRevision = await getMeta(env, 'job_feed_catalog_revision');
  if (Number(total?.c || 0) === 0 || catalogRevision !== FEED_CATALOG_REVISION) {
    try {
      await refreshJobs(env);
      await setMeta(env, 'job_feed_catalog_revision', FEED_CATALOG_REVISION);
    } catch (error) {
      console.error('Initial or updated job-source import failed', error);
    }
  } else {
    // Keep the deployed catalogue fresh without slowing down this request.
    const lastIngest = await getMeta(env, 'last_ingest');
    const lastAttempt = await getMeta(env, 'last_ingest_attempt');
    let lastAt = 0;
    try {
      lastAt = Date.parse(JSON.parse(lastIngest || '{}')?.at || '') || 0;
    } catch {
      lastAt = 0;
    }
    const attemptAt = lastAttempt ? Date.parse(lastAttempt) || 0 : 0;
    const staleAfterMs = 2 * 60 * 60 * 1000;

    if (ctx?.waitUntil && Date.now() - Math.max(lastAt, attemptAt) > staleAfterMs) {
      ctx.waitUntil(
        refreshJobs(env).catch((error) => console.error('Background job refresh failed', error))
      );
    }
  }

  const { where, binds } = buildJobFilterClause({
    q,
    location,
    remote,
    workMode,
    country,
    eligibility,
    eligibleFrom,
    postedWithin,
    category,
    type,
    source,
  });
  const orderBy =
    sort === 'oldest'
      ? 'CASE WHEN posted_at IS NULL THEN 1 ELSE 0 END ASC, posted_at ASC'
      : sort === 'company'
        ? 'LOWER(company) ASC, CASE WHEN posted_at IS NULL THEN 1 ELSE 0 END ASC, posted_at DESC'
        : sort === 'rwanda'
          ? `CASE WHEN country = 'Rwanda' OR location LIKE '%Rwanda%' OR location LIKE '%Kigali%' THEN 0 WHEN country IN ('Kenya','Uganda','Tanzania','Burundi','DR Congo') THEN 1 WHEN country = 'Worldwide' THEN 2 ELSE 3 END ASC, CASE WHEN posted_at IS NULL THEN 1 ELSE 0 END ASC, posted_at DESC`
          : 'CASE WHEN posted_at IS NULL THEN 1 ELSE 0 END ASC, posted_at DESC';

  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE ${where}`)
    .bind(...binds)
    .first();
  const rows = await env.DB.prepare(
    `SELECT * FROM jobs WHERE ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`
  )
    .bind(...binds, pageSize, offset)
    .all();

  const matches = Number(countRow?.c || 0);
  return json({
    jobs: (rows.results || []).map(serializeJob),
    total: matches,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(matches / pageSize)),
    hasMore: offset + pageSize < matches,
  });
}

export async function jobFilters({ env }) {
  const [categories, types, sources, workModes, countries, jobs, lastIngest] = await Promise.all([
    env.DB.prepare(
      `SELECT category AS value, COUNT(*) AS count FROM jobs WHERE ${ACTIVE_NOT_EXPIRED}
       GROUP BY category ORDER BY count DESC LIMIT 24`
    ).all(),
    env.DB.prepare(
      `SELECT employment_type AS value, COUNT(*) AS count FROM jobs
       WHERE ${ACTIVE_NOT_EXPIRED} AND employment_type IS NOT NULL AND employment_type != ''
       GROUP BY employment_type ORDER BY count DESC LIMIT 12`
    ).all(),
    env.DB.prepare(
      `SELECT source AS value, COUNT(*) AS count FROM jobs WHERE ${ACTIVE_NOT_EXPIRED}
       GROUP BY source ORDER BY count DESC`
    ).all(),
    env.DB.prepare(
      `SELECT work_mode AS value, COUNT(*) AS count FROM jobs WHERE ${ACTIVE_NOT_EXPIRED}
       GROUP BY work_mode ORDER BY count DESC`
    ).all(),
    env.DB.prepare(
      `SELECT country AS value, COUNT(*) AS count FROM jobs
       WHERE ${ACTIVE_NOT_EXPIRED} AND country IS NOT NULL AND country != ''
       GROUP BY country ORDER BY CASE
         WHEN country = 'Rwanda' THEN 0
         WHEN country IN ('Kenya','Uganda','Tanzania','Burundi','DR Congo','Ethiopia') THEN 1
         WHEN country = 'Worldwide' THEN 2
         ELSE 3
       END, count DESC LIMIT 30`
    ).all(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE ${ACTIVE_NOT_EXPIRED}`).first(),
    getMeta(env, 'last_ingest'),
  ]);

  let refreshedAt = null;
  let ingestErrors = [];
  if (lastIngest) {
    try {
      const parsed = JSON.parse(lastIngest);
      refreshedAt = parsed.at || null;
      ingestErrors = parsed.errors || [];
    } catch {
      refreshedAt = null;
    }
  }

  return json({
    categories: categories.results || [],
    types: types.results || [],
    sources: sources.results || [],
    workModes: workModes.results || [],
    countries: countries.results || [],
    eligibilityTags: [
      'Rwanda Priority',
      'East Africa',
      'No Location Barrier',
      'NGO & Humanitarian',
      'Entry-Level Friendly',
      'Support & Operations',
      'Multilingual',
    ],
    total: Number(jobs?.c || 0),
    refreshedAt,
    ingestErrors,
  });
}

export async function getJob({ env, params, user }) {
  const row = await env.DB.prepare(`SELECT * FROM jobs WHERE id = ?`).bind(params.id).first();
  if (!row) return fail(404, 'That job could not be found.');
  const expired = Boolean(row.expires_at && Date.parse(row.expires_at) < Date.now());
  const sourceFresh = row.source === 'internal' || Boolean(
    row.source_verified_at && Date.now() - Date.parse(row.source_verified_at) <= 72 * 60 * 60 * 1000 &&
    (row.expires_at || Date.now() - Date.parse(row.posted_at || row.created_at) <= 30 * 86400000)
  );
  if ((!row.is_active || expired || !sourceFresh) && user?.role !== 'admin') {
    return fail(404, expired ? 'This job posting has passed its application deadline.' : 'This job posting is no longer open.');
  }

  let application = null;
  let saved = false;

  if (user) {
    const app = await env.DB.prepare(
      `SELECT * FROM applications WHERE job_id = ? AND user_id = ?`
    )
      .bind(row.id, user.id)
      .first();
    application = app ? serializeApplication(app) : null;

    const bookmark = await env.DB.prepare(
      `SELECT 1 AS found FROM saved_jobs WHERE job_id = ? AND user_id = ?`
    )
      .bind(row.id, user.id)
      .first();
    saved = Boolean(bookmark);
  }

  return json({ job: serializeJob(row), application, saved });
}

/* ------------------------------------------------------------------ */
/* Auth                                                               */
/* ------------------------------------------------------------------ */

export async function register({ request, env }) {
  const ip = clientIp(request);
  if (!(await consumeRateLimit(env, 'register', ip, 10, 10 * 60 * 1000))) {
    return fail(429, 'Too many registration attempts. Please wait a few minutes and try again.');
  }

  const body = await jsonBody(request);
  const name = readString(body.name, 80);
  const email = readString(body.email, 160).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const headline = readString(body.headline, 120);

  if (name.length < 2) return fail(400, 'Please enter your full name.');
  if (!EMAIL_RE.test(email)) return fail(400, 'Please enter a valid email address.');
  if (password.length < 15) return fail(400, 'Password must be at least 15 characters.');
  if (password.length > 200) return fail(400, 'Password is too long.');

  try {
    if (await isPasswordBlocklisted(password)) {
      return fail(400, 'Choose a password that has not appeared in known breaches and does not include the TalentHub name.');
    }
  } catch {
    console.error('Password screening service unavailable during registration');
    return fail(503, 'Password safety checks are temporarily unavailable. Please try again shortly.');
  }

  const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
  if (existing) {
    return fail(409, 'An account with that email already exists. Try signing in.');
  }

  const adminCount = await env.DB.prepare(
    `SELECT COUNT(*) AS c FROM users WHERE role = 'admin'`
  ).first();
  const firstAdmin = Number(adminCount?.c || 0) === 0;
  const invite = typeof env.ADMIN_INVITE_CODE === 'string' ? env.ADMIN_INVITE_CODE.trim() : '';
  const inviteConfigured = invite.length > 0;
  const suppliedInvite = readString(body.adminInvite || body.inviteCode, 200);
  const invited = inviteConfigured && suppliedInvite === invite;
  // Admin self-bootstrap is limited to one atomic, database-backed claim. Future
  // administrators must be promoted by an existing administrator or an operator.
  const bootstrapRequested = firstAdmin && invited;
  const bootstrapClaim = bootstrapRequested ? await claimFirstAdminBootstrap(env) : null;
  const role = bootstrapClaim ? 'admin' : 'candidate';

  const id = uuid();
  const now = nowIso();
  const passwordHash = await hashPassword(password);

  try {
    await env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, name, role, headline, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, email, passwordHash, name, role, headline, now, now)
      .run();
  } catch (error) {
    if (bootstrapClaim) await finishAdminBootstrap(env, bootstrapClaim, false);
    if (String(error?.message || '').toLowerCase().includes('unique')) {
      return fail(409, 'An account with that email already exists. Try signing in.');
    }
    throw error;
  }

  if (bootstrapClaim) await finishAdminBootstrap(env, bootstrapClaim, true);

  const row = await env.DB.prepare(`SELECT * FROM users WHERE id = ?`).bind(id).first();
  const token = await createSession(env, id);

  return json(
    { user: mapUser(row), firstAdmin: role === 'admin' && firstAdmin },
    201,
    { 'set-cookie': sessionCookie(request, token) }
  );
}

export async function login({ request, env }) {
  const body = await jsonBody(request);
  const email = readString(body.email, 160).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const ip = clientIp(request);

  if (!(await consumeRateLimit(env, 'login', ip, 12, 10 * 60 * 1000))) {
    return fail(429, 'Too many sign-in attempts. Please wait a few minutes and try again.');
  }

  if (!email || !password) return fail(400, 'Email and password are required.');

  const row = await env.DB.prepare(`SELECT * FROM users WHERE email = ?`).bind(email).first();
  const valid = row ? await verifyPassword(password, row.password_hash) : false;

  if (!row || !valid || !row.is_active) {
    return fail(401, 'Email or password is incorrect.');
  }

  if (passwordHashNeedsUpgrade(row.password_hash)) {
    const upgradedHash = await hashPassword(password);
    await env.DB.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
      .bind(upgradedHash, nowIso(), row.id)
      .run();
  }
  await env.DB.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(nowIso()).run();

  const token = await createSession(env, row.id);
  return json(
    { user: mapUser(row) },
    200,
    { 'set-cookie': sessionCookie(request, token) }
  );
}

export async function logout({ request, env }) {
  await destroySession(env, request);
  return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie(request) });
}

export async function me({ user }) {
  return json({ user });
}

function sanitizeCvData(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const experience = Array.isArray(raw.experience)
    ? raw.experience
        .slice(0, 10)
        .map((item) => ({
          role: readString(item?.role, 120),
          company: readString(item?.company, 120),
          period: readString(item?.period, 60),
          details: readString(item?.details, 1000),
        }))
        .filter((item) => item.role || item.company)
    : [];
  const education = Array.isArray(raw.education)
    ? raw.education
        .slice(0, 6)
        .map((item) => ({
          degree: readString(item?.degree, 120),
          school: readString(item?.school, 120),
          year: readString(item?.year, 40),
        }))
        .filter((item) => item.degree || item.school)
    : [];
  const certifications = Array.isArray(raw.certifications)
    ? raw.certifications.slice(0, 10).map((c) => readString(c, 120)).filter(Boolean)
    : [];
  return {
    summary: readString(raw.summary, 1500),
    experience,
    education,
    certifications,
  };
}

export async function updateProfile({ request, env, user }) {
  if (!user) return fail(401, 'Please sign in to continue.');

  const body = await jsonBody(request);
  const fields = {
    name: { column: 'name', max: 80, required: true },
    headline: { column: 'headline', max: 120 },
    bio: { column: 'bio', max: 2000 },
    location: { column: 'location', max: 120 },
    skills: { column: 'skills', max: 500 },
    languages: { column: 'languages', max: 200 },
    phone: { column: 'phone', max: 40 },
    resumeUrl: { column: 'resume_url', max: 1000, url: true },
    portfolioUrl: { column: 'portfolio_url', max: 1000, url: true },
    linkedinUrl: { column: 'linkedin_url', max: 1000, url: true },
  };

  const updates = [];
  const values = [];

  for (const [key, config] of Object.entries(fields)) {
    if (!(key in body)) continue;
    const value = readString(body[key], config.max);
    if (config.required && !value) return fail(400, 'Name cannot be empty.');
    if (config.url && value && !isHttpUrl(value)) {
      return fail(400, 'Links must be full URLs starting with http:// or https://');
    }
    updates.push(`${config.column} = ?`);
    values.push(value);
  }

  if ('cvData' in body) {
    const cleanCv = sanitizeCvData(body.cvData);
    updates.push('cv_data = ?');
    values.push(cleanCv ? JSON.stringify(cleanCv) : '');
  }

  if (updates.length === 0) return fail(400, 'Nothing to update.');

  values.push(nowIso(), user.id);
  await env.DB.prepare(
    `UPDATE users SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`
  )
    .bind(...values)
    .run();

  const row = await env.DB.prepare(`SELECT * FROM users WHERE id = ?`).bind(user.id).first();
  return json({ user: mapUser(row) });
}

export async function changePassword({ request, env, user }) {
  if (!user) return fail(401, 'Please sign in to continue.');

  const body = await jsonBody(request);
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (newPassword.length < 15) return fail(400, 'New password must be at least 15 characters.');
  if (newPassword.length > 200) return fail(400, 'New password is too long.');
  try {
    if (await isPasswordBlocklisted(newPassword)) {
      return fail(400, 'Choose a password that has not appeared in known breaches and does not include the TalentHub name.');
    }
  } catch {
    console.error('Password screening service unavailable during password change');
    return fail(503, 'Password safety checks are temporarily unavailable. Please try again shortly.');
  }

  const row = await env.DB.prepare(`SELECT password_hash FROM users WHERE id = ?`).bind(user.id).first();
  if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
    return fail(400, 'Your current password is incorrect.');
  }

  const passwordHash = await hashPassword(newPassword);
  await env.DB.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
    .bind(passwordHash, nowIso(), user.id)
    .run();

  // Rotate sessions: revoke all previous sessions and issue a fresh token for this client.
  await destroyAllUserSessions(env, user.id);
  const freshToken = await createSession(env, user.id);
  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.role,
    action: 'account.password_changed',
    targetType: 'user',
    targetId: user.id,
  });

  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(request, freshToken) });
}

/* ------------------------------------------------------------------ */
/* Candidate actions                                                  */
/* ------------------------------------------------------------------ */

export async function applyToJob({ request, env, params, user }) {
  if (!user) return fail(401, 'Please sign in to apply.');
  if (!(await consumeRateLimit(env, 'apply', user.id, 10, 60 * 60 * 1000))) {
    return fail(429, 'Too many applications submitted recently. Please try again later.');
  }

  const body = await jsonBody(request);
  const job = await env.DB.prepare(`SELECT * FROM jobs WHERE id = ?`).bind(params.id).first();
  const sourceFresh = job?.source === 'internal' || Boolean(
    job?.source_verified_at && Date.now() - Date.parse(job.source_verified_at) <= 72 * 60 * 60 * 1000 &&
    (job.expires_at || Date.now() - Date.parse(job.posted_at || job.created_at) <= 30 * 86400000)
  );
  if (!job || !job.is_active || !sourceFresh || (job.expires_at && Date.parse(job.expires_at) < Date.now())) {
    return fail(404, 'This job is no longer accepting applications.');
  }

  const coverLetter = readString(body.coverLetter, 4000);
  if (coverLetter.length < 30) {
    return fail(400, 'Please write a short cover letter (at least 30 characters).');
  }

  const useBuiltCv = Boolean(body.useBuiltCv);
  const providedUrl = readString(body.resumeUrl, 1000);
  let resumeUrl = providedUrl || user.resumeUrl;
  if ((useBuiltCv || !resumeUrl) && user.hasBuiltCv) {
    resumeUrl = `talenthub://cv/${user.id}`;
  }
  if (!resumeUrl) {
    return fail(400, 'Add a resume link or build your free TalentHub CV in your profile before applying.');
  }
  if (!resumeUrl.startsWith('talenthub://cv/') && !isHttpUrl(resumeUrl)) {
    return fail(400, 'Resume link must start with http:// or https://');
  }

  const expectedSalary = readString(body.expectedSalary, 100);
  const availability = readString(body.availability, 100);

  const existing = await env.DB.prepare(
    `SELECT id FROM applications WHERE job_id = ? AND user_id = ?`
  )
    .bind(job.id, user.id)
    .first();
  if (existing) return fail(409, 'You have already applied to this role.');

  const id = uuid();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO applications (id, job_id, user_id, cover_letter, resume_url, expected_salary, availability, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`
  )
    .bind(id, job.id, user.id, coverLetter, resumeUrl, expectedSalary, availability, now, now)
    .run();

  if (!user.resumeUrl && !resumeUrl.startsWith('talenthub://cv/')) {
    await env.DB.prepare(`UPDATE users SET resume_url = ?, updated_at = ? WHERE id = ?`)
      .bind(resumeUrl, now, user.id)
      .run();
  }

  const row = await env.DB.prepare(
    `SELECT a.*, j.title AS job_title, j.company AS job_company FROM applications a
     JOIN jobs j ON j.id = a.job_id WHERE a.id = ?`
  )
    .bind(id)
    .first();

  return json({ application: serializeApplication(row) }, 201);
}

export async function myApplications({ env, user }) {
  if (!user) return fail(401, 'Please sign in to continue.');

  const rows = await env.DB.prepare(
    `SELECT a.*, j.title AS job_title, j.company AS job_company, j.location AS job_location,
            j.is_active AS job_active, j.source AS job_source, j.apply_url AS job_apply_url
     FROM applications a JOIN jobs j ON j.id = a.job_id
     WHERE a.user_id = ? ORDER BY a.created_at DESC LIMIT 200`
  )
    .bind(user.id)
    .all();

  const results = (rows.results || []).map(serializeApplication);
  return json({
    applications: results,
    counts: {
      total: results.length,
      active: results.filter((a) => !['withdrawn', 'rejected'].includes(a.status)).length,
      interview: results.filter((a) => a.status === 'interview' || a.status === 'offer').length,
      offers: results.filter((a) => a.status === 'offer').length,
    },
  });
}

export async function withdrawApplication({ env, params, user }) {
  if (!user) return fail(401, 'Please sign in to continue.');

  const result = await env.DB.prepare(
    `UPDATE applications SET status = 'withdrawn', updated_at = ?
     WHERE id = ? AND user_id = ? AND status NOT IN ('withdrawn', 'offer')`
  )
    .bind(nowIso(), params.id, user.id)
    .run();

  if (!result.meta || result.meta.changes === 0) {
    return fail(400, 'This application cannot be withdrawn.');
  }
  return json({ ok: true });
}

export async function savedJobs({ env, user }) {
  if (!user) return fail(401, 'Please sign in to continue.');

  const rows = await env.DB.prepare(
    `SELECT j.*, s.created_at AS saved_at FROM saved_jobs s
     JOIN jobs j ON j.id = s.job_id
     WHERE s.user_id = ? AND j.is_active = 1
       AND (j.source = 'internal' OR (j.source_verified_at IS NOT NULL AND datetime(j.source_verified_at) >= datetime('now', '-3 days')
         AND (j.expires_at IS NOT NULL OR datetime(COALESCE(j.posted_at, j.created_at)) >= datetime('now', '-30 days'))))
     ORDER BY s.created_at DESC LIMIT 100`
  )
    .bind(user.id)
    .all();

  return json({ jobs: (rows.results || []).map(serializeJob) });
}

export async function saveJob({ env, params, user }) {
  if (!user) return fail(401, 'Please sign in to save jobs.');

  const job = await env.DB.prepare(`SELECT id FROM jobs WHERE id = ? AND is_active = 1`)
    .bind(params.id)
    .first();
  if (!job) return fail(404, 'That job could not be found.');

  await env.DB.prepare(
    `INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?) ON CONFLICT(user_id, job_id) DO NOTHING`
  )
    .bind(user.id, job.id)
    .run();

  return json({ saved: true });
}

export async function unsaveJob({ env, params, user }) {
  if (!user) return fail(401, 'Please sign in to continue.');

  await env.DB.prepare(`DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?`)
    .bind(user.id, params.id)
    .run();

  return json({ saved: false });
}

/* ------------------------------------------------------------------ */
/* Admin                                                              */
/* ------------------------------------------------------------------ */

function requireAdmin(user) {
  if (!user) return fail(401, 'Please sign in to continue.');
  if (user.role !== 'admin') return fail(403, 'Administrator access is required.');
  return null;
}

export async function adminOverview({ env, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const [users, jobs, applications, byStatus, recentApplications, recentUsers] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS c FROM users`).first(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE is_active = 1`).first(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM applications`).first(),
    env.DB.prepare(`SELECT status, COUNT(*) AS count FROM applications GROUP BY status`).all(),
    env.DB.prepare(
      `SELECT a.*, j.title AS job_title, j.company AS job_company,
              u.name AS user_name, u.email AS user_email, u.headline AS user_headline
       FROM applications a JOIN jobs j ON j.id = a.job_id JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC LIMIT 6`
    ).all(),
    env.DB.prepare(
      `SELECT id, name, email, role, headline, created_at FROM users ORDER BY created_at DESC LIMIT 6`
    ).all(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM saved_jobs`).first(),
  ]);

  const statuses = {};
  for (const row of byStatus.results || []) statuses[row.status] = Number(row.count || 0);

  return json({
    totals: {
      users: Number(users?.c || 0),
      activeJobs: Number(jobs?.c || 0),
      applications: Number(applications?.c || 0),
      savedJobs: Number(savedJobs?.c || 0),
    },
    statuses,
    recentApplications: (recentApplications.results || []).map(serializeApplication),
    recentUsers: (recentUsers.results || []).map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      headline: row.headline,
      createdAt: row.created_at,
    })),
  });
}

export async function adminJobs({ env, url, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const q = readString(url.searchParams.get('q'), 80);
  const page = clampInt(url.searchParams.get('page'), 1, 1, 500);
  const pageSize = clampInt(url.searchParams.get('pageSize'), 20, 1, 100);
  const offset = (page - 1) * pageSize;

  const clauses = ['1 = 1'];
  const binds = [];
  if (q) {
    clauses.push(`(title LIKE ? ESCAPE '\\' OR company LIKE ? ESCAPE '\\')`);
    binds.push(`%${escapeLike(q)}%`, `%${escapeLike(q)}%`);
  }

  const where = clauses.join(' AND ');
  const [countRow, rows] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE ${where}`).bind(...binds).first(),
    env.DB.prepare(
      `SELECT * FROM jobs WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    )
      .bind(...binds, pageSize, offset)
      .all(),
  ]);

  return json({
    jobs: (rows.results || []).map(serializeJob),
    total: Number(countRow?.c || 0),
    page,
    pageSize,
  });
}

export async function adminCreateJob({ request, env, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const body = await jsonBody(request);
  const title = readString(body.title, 160);
  const company = readString(body.company, 120);
  const description = readString(body.description, 9000);
  const category = readString(body.category, 60) || 'General';
  const location = readString(body.location, 120) || 'Kigali, Rwanda';
  const country = readString(body.country, 60) || (/rwanda|kigali/i.test(location) ? 'Rwanda' : 'Worldwide');
  const rawMode = readString(body.workMode, 20).toLowerCase();
  const remote = body.remote === true || body.remote === 1 || body.remote === '1' || rawMode === 'remote';
  const workMode = ['remote', 'hybrid', 'onsite'].includes(rawMode) ? rawMode : remote ? 'remote' : 'onsite';
  const employmentType = readString(body.employmentType, 60);
  const salary = readString(body.salary, 120);
  const applyUrl = readString(body.applyUrl, 1000);
  const expiresAt = body.expiresAt ? normalizeDeadline(body.expiresAt) : null;
  const refugeeTags = Array.isArray(body.refugeeTags)
    ? body.refugeeTags.map((t) => readString(t, 40)).filter(Boolean).slice(0, 6)
    : [];

  if (title.length < 3) return fail(400, 'Job title is required.');
  if (company.length < 2) return fail(400, 'Company name is required.');
  if (description.length < 30) return fail(400, 'Add a job description (at least 30 characters).');
  if (applyUrl && !isHttpUrl(applyUrl)) return fail(400, 'Apply link must start with http:// or https://');

  const id = `internal:${uuid()}`;
  const now = nowIso();
  const searchText = [
    title,
    company,
    location,
    country,
    workMode,
    category,
    employmentType,
    salary,
    refugeeTags.join(' '),
    description,
  ]
    .join(' ')
    .toLowerCase()
    .slice(0, 4000);

  await env.DB.prepare(
    `INSERT INTO jobs (id, source, source_id, title, company, location, country, work_mode, remote, category,
       employment_type, salary, description, apply_url, tags, refugee_tags, search_text, posted_at, expires_at,
       source_verified_at, source_name, source_type, eligible_countries, eligibility_note, posted_by,
       edited_by_admin, is_active, created_at, updated_at)
     VALUES (?, 'internal', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, NULL, 'TalentHub', 'internal', '[]', '', ?, 1, 1, ?, ?)`
  )
    .bind(
      id,
      id,
      title,
      company,
      location,
      country,
      workMode,
      workMode === 'remote' ? 1 : 0,
      category,
      employmentType,
      salary,
      description,
      applyUrl || null,
      JSON.stringify(refugeeTags),
      searchText,
      now,
      expiresAt,
      user.id,
      now,
      now
    )
    .run();

  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.role,
    action: 'admin.job_created',
    targetType: 'job',
    targetId: id,
    metadata: { title, company },
  });

  const row = await env.DB.prepare(`SELECT * FROM jobs WHERE id = ?`).bind(id).first();
  return json({ job: serializeJob(row) }, 201);
}

export async function adminUpdateJob({ request, env, params, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const existing = await env.DB.prepare(`SELECT * FROM jobs WHERE id = ?`).bind(params.id).first();
  if (!existing) return fail(404, 'Job not found.');

  const body = await jsonBody(request);
  const updates = [];
  const values = [];

  const strings = {
    title: ['title', 160],
    company: ['company', 120],
    location: ['location', 120],
    country: ['country', 60],
    category: ['category', 60],
    employmentType: ['employment_type', 60],
    salary: ['salary', 120],
    description: ['description', 9000],
  };

  for (const [key, [column, max]] of Object.entries(strings)) {
    if (!(key in body)) continue;
    const value = readString(body[key], max);
    updates.push(`${column} = ?`);
    values.push(value);
  }

  if ('applyUrl' in body) {
    const value = readString(body.applyUrl, 1000);
    if (value && !isHttpUrl(value)) return fail(400, 'Apply link must start with http:// or https://');
    updates.push('apply_url = ?');
    values.push(value || null);
  }
  if ('workMode' in body) {
    const mode = readString(body.workMode, 20).toLowerCase();
    if (['remote', 'hybrid', 'onsite'].includes(mode)) {
      updates.push('work_mode = ?', 'remote = ?');
      values.push(mode, mode === 'remote' ? 1 : 0);
    }
  } else if ('remote' in body) {
    const isRemote = body.remote === true || body.remote === 1 || body.remote === '1';
    updates.push('remote = ?', 'work_mode = ?');
    values.push(isRemote ? 1 : 0, isRemote ? 'remote' : 'onsite');
  }
  if ('refugeeTags' in body && Array.isArray(body.refugeeTags)) {
    const clean = body.refugeeTags.map((t) => readString(t, 40)).filter(Boolean).slice(0, 6);
    updates.push('refugee_tags = ?');
    values.push(JSON.stringify(clean));
  }
  if ('isActive' in body) {
    updates.push('is_active = ?');
    values.push(body.isActive ? 1 : 0);
  }
  if ('expiresAt' in body) {
    updates.push('expires_at = ?');
    values.push(body.expiresAt ? normalizeDeadline(body.expiresAt) : null);
  }

  if (updates.length === 0) return fail(400, 'Nothing to update.');

  values.push(nowIso(), params.id);
  await env.DB.prepare(
    `UPDATE jobs SET ${updates.join(', ')}, edited_by_admin = 1, updated_at = ? WHERE id = ?`
  )
    .bind(...values)
    .run();

  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.role,
    action: 'admin.job_updated',
    targetType: 'job',
    targetId: params.id,
    metadata: { fields: Object.keys(body) },
  });

  const row = await env.DB.prepare(`SELECT * FROM jobs WHERE id = ?`).bind(params.id).first();
  return json({ job: serializeJob(row) });
}

export async function adminRefresh({ env, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const summary = await refreshJobs(env);
  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.role,
    action: 'admin.feeds_refreshed',
    targetType: 'feeds',
    metadata: { fetched: summary.fetched, errorCount: summary.errors?.length || 0 },
  });
  return json({ summary });
}

export async function adminApplications({ env, url, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const status = readString(url.searchParams.get('status'), 30);
  const page = clampInt(url.searchParams.get('page'), 1, 1, 500);
  const pageSize = clampInt(url.searchParams.get('pageSize'), 20, 1, 100);
  const offset = (page - 1) * pageSize;

  const clauses = ['1 = 1'];
  const binds = [];
  if (status && APPLICATION_STATUSES.includes(status)) {
    clauses.push('a.status = ?');
    binds.push(status);
  }

  const where = clauses.join(' AND ');
  const [countRow, rows] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS c FROM applications a WHERE ${where}`).bind(...binds).first(),
    env.DB.prepare(
      `SELECT a.*, j.title AS job_title, j.company AS job_company, j.location AS job_location,
              j.is_active AS job_active, j.source AS job_source, j.apply_url AS job_apply_url,
              u.name AS user_name, u.email AS user_email, u.headline AS user_headline
       FROM applications a JOIN jobs j ON j.id = a.job_id JOIN users u ON u.id = a.user_id
       WHERE ${where} ORDER BY a.created_at DESC LIMIT ? OFFSET ?`
    )
      .bind(...binds, pageSize, offset)
      .all(),
  ]);

  return json({
    applications: (rows.results || []).map(serializeApplication),
    total: Number(countRow?.c || 0),
    page,
    pageSize,
  });
}

export async function adminUpdateApplication({ request, env, params, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const existing = await env.DB.prepare(`SELECT * FROM applications WHERE id = ?`)
    .bind(params.id)
    .first();
  if (!existing) return fail(404, 'Application not found.');

  const body = await jsonBody(request);
  const updates = [];
  const values = [];

  if ('status' in body) {
    const status = readString(body.status, 30);
    if (!APPLICATION_STATUSES.includes(status) || status === 'withdrawn') {
      return fail(400, 'Unknown application status.');
    }
    updates.push('status = ?');
    values.push(status);
  }
  if ('note' in body) {
    updates.push('admin_note = ?');
    values.push(readString(body.note, 1000));
  }

  if (updates.length === 0) return fail(400, 'Nothing to update.');

  values.push(nowIso(), params.id);
  await env.DB.prepare(`UPDATE applications SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`)
    .bind(...values)
    .run();

  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.role,
    action: 'admin.application_updated',
    targetType: 'application',
    targetId: params.id,
    metadata: { status: body.status || existing.status },
  });

  const row = await env.DB.prepare(
    `SELECT a.*, j.title AS job_title, j.company AS job_company, j.location AS job_location,
            j.is_active AS job_active, j.source AS job_source, j.apply_url AS job_apply_url,
            u.name AS user_name, u.email AS user_email, u.headline AS user_headline
     FROM applications a JOIN jobs j ON j.id = a.job_id JOIN users u ON u.id = a.user_id
     WHERE a.id = ?`
  )
    .bind(params.id)
    .first();

  return json({ application: serializeApplication(row) });
}

export async function adminUsers({ env, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const rows = await env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.is_active, u.headline, u.location, u.created_at,
            (SELECT COUNT(*) FROM applications a WHERE a.user_id = u.id) AS application_count
     FROM users u ORDER BY u.created_at DESC LIMIT 500`
  ).all();

  return json({
    users: (rows.results || []).map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      isActive: Boolean(row.is_active),
      headline: row.headline || '',
      location: row.location || '',
      applicationCount: Number(row.application_count || 0),
      createdAt: row.created_at,
    })),
  });
}

export async function adminUpdateUser({ request, env, params, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  if (params.id === user.id) return fail(400, 'You cannot change your own account here.');

  const target = await env.DB.prepare(`SELECT id, role, is_active FROM users WHERE id = ?`)
    .bind(params.id).first();
  if (!target) return fail(404, 'User not found.');

  const body = await jsonBody(request);
  const role = body.role === undefined ? target.role : readString(body.role, 20);
  if (!['candidate', 'admin'].includes(role)) return fail(400, 'Role must be candidate or admin.');
  const isActive = body.isActive === undefined ? Boolean(target.is_active) : body.isActive;
  if (typeof isActive !== 'boolean') return fail(400, 'Account status must be active or suspended.');
  if (body.role === undefined && body.isActive === undefined) return fail(400, 'No account changes were provided.');

  const removesActiveAdmin = target.role === 'admin' && target.is_active &&
    (role === 'candidate' || !isActive);
  if (removesActiveAdmin) {
    const admins = await env.DB.prepare(
      `SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?`
    ).bind(params.id).first();
    if (Number(admins?.c || 0) <= 0) return fail(400, 'You need at least one active administrator.');
  }

  await env.DB.prepare(`UPDATE users SET role = ?, is_active = ?, updated_at = ? WHERE id = ?`)
    .bind(role, isActive ? 1 : 0, nowIso(), params.id).run();

  if ((target.role === 'admin' && role === 'candidate') || !isActive) {
    await destroyAllUserSessions(env, params.id);
  }
  if (target.role !== role) {
    await writeAuditLog(env, {
      actorId: user.id, actorRole: user.role, action: 'admin.user_role_updated',
      targetType: 'user', targetId: params.id, metadata: { from: target.role, to: role },
    });
  }
  if (Boolean(target.is_active) !== isActive) {
    await writeAuditLog(env, {
      actorId: user.id, actorRole: user.role,
      action: isActive ? 'admin.user_reactivated' : 'admin.user_suspended',
      targetType: 'user', targetId: params.id,
    });
  }
  return json({ ok: true, role, isActive });
}

export async function adminDeleteUser({ env, params, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  if (params.id === user.id) return fail(400, 'You cannot delete your own account here.');

  const target = await env.DB.prepare(`SELECT id, role, is_active FROM users WHERE id = ?`)
    .bind(params.id).first();
  if (!target) return fail(404, 'User not found.');
  if (target.role === 'admin' && target.is_active) {
    const admins = await env.DB.prepare(
      `SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?`
    ).bind(params.id).first();
    if (Number(admins?.c || 0) <= 0) return fail(400, 'You need at least one active administrator.');
  }

  await destroyAllUserSessions(env, params.id);
  await env.DB.prepare(`DELETE FROM users WHERE id = ?`).bind(params.id).run();
  await writeAuditLog(env, {
    actorId: user.id, actorRole: user.role, action: 'admin.user_deleted',
    targetType: 'user', targetId: params.id, metadata: { role: target.role },
  });
  return json({ ok: true });
}

/* ------------------------------------------------------------------ */
/* Language & Skill Matching + Saved Search Alerts                    */
/* ------------------------------------------------------------------ */

const LANGUAGE_ALIASES = {
  french: ['french', 'français', 'francais', 'bilingual'],
  swahili: ['swahili', 'kiswahili'],
  kinyarwanda: ['kinyarwanda'],
  arabic: ['arabic', 'arabe'],
  english: ['english'],
};

export async function recommendedJobs({ env, user }) {
  if (!user) return fail(401, 'Please sign in to see matched roles.');

  const langs = String(user.languages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const skills = String(user.skills || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const wantsRwanda = /\b(rwanda|kigali|east africa)\b/i.test(user.location || '');

  const rows = await env.DB.prepare(
    `SELECT * FROM jobs WHERE ${ACTIVE_NOT_EXPIRED} ORDER BY COALESCE(posted_at, created_at) DESC LIMIT 250`
  ).all();

  const scored = [];
  for (const row of rows.results || []) {
    const haystack = `${row.title} ${row.company} ${row.location} ${row.country} ${row.search_text || ''}`.toLowerCase();
    const rTags = parseTags(row.refugee_tags);
    let score = 0;
    const matchReasons = [];

    for (const lang of langs) {
      const lower = lang.toLowerCase();
      const aliases = LANGUAGE_ALIASES[lower] || [lower];
      if (aliases.some((alias) => haystack.includes(alias))) {
        score += 30;
        matchReasons.push(`Language: ${lang}`);
      }
    }

    let skillHits = 0;
    for (const skill of skills) {
      if (haystack.includes(skill.toLowerCase())) {
        score += 20;
        skillHits += 1;
        if (skillHits <= 3) matchReasons.push(`Skill: ${skill}`);
      }
    }

    if (row.country === 'Rwanda' || rTags.includes('Rwanda Priority')) {
      score += wantsRwanda ? 25 : 8;
      if (wantsRwanda) matchReasons.push('Rwanda Priority');
    } else if (rTags.includes('No Location Barrier')) {
      score += 10;
      matchReasons.push('No Location Barrier');
    }

    if (score > 0 && matchReasons.length > 0) {
      scored.push({
        ...serializeJob(row),
        matchScore: score,
        matchReasons: matchReasons.slice(0, 4),
      });
    }
  }

  scored.sort((a, b) => b.matchScore - a.matchScore);
  return json({
    jobs: scored.slice(0, 12),
    profileReady: langs.length > 0 || skills.length > 0 || wantsRwanda,
  });
}

function sanitizeAlertQuery(raw) {
  if (!raw || typeof raw !== 'object') return {};
  return {
    q: readString(raw.q, 80),
    location: readString(raw.location, 80),
    workMode: readString(raw.workMode, 20).toLowerCase(),
    country: readString(raw.country, 60),
    eligibility: readString(raw.eligibility, 60),
    category: readString(raw.category, 60),
    source: readString(raw.source, 30),
  };
}

export async function listAlerts({ env, user }) {
  if (!user) return fail(401, 'Please sign in to view job alerts.');

  const rows = await env.DB.prepare(
    `SELECT * FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
  )
    .bind(user.id)
    .all();

  const alerts = await Promise.all(
    (rows.results || []).map(async (row) => {
      let query = {};
      try {
        query = JSON.parse(row.query_json || '{}');
      } catch {
        query = {};
      }
      const { where, binds } = buildJobFilterClause(query);
      const totalRow = await env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE ${where}`)
        .bind(...binds)
        .first();
      const newRow = await env.DB.prepare(
        `SELECT COUNT(*) AS c FROM jobs WHERE ${where} AND datetime(COALESCE(posted_at, created_at)) > datetime(?)`
      )
        .bind(...binds, row.last_checked_at)
        .first();

      return {
        id: row.id,
        name: row.name,
        query,
        matchCount: Number(totalRow?.c || 0),
        newCount: Number(newRow?.c || 0),
        lastCheckedAt: row.last_checked_at,
        createdAt: row.created_at,
      };
    })
  );

  return json({ alerts });
}

export async function createAlert({ request, env, user }) {
  if (!user) return fail(401, 'Please sign in to save a job alert.');

  const body = await jsonBody(request);
  const name = readString(body.name, 80);
  if (!name) return fail(400, 'Please provide a name for this job alert.');

  const query = sanitizeAlertQuery(body.query);
  if (!Object.values(query).some(Boolean)) {
    return fail(400, 'Select at least one search filter before saving an alert.');
  }

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS c FROM saved_searches WHERE user_id = ?`
  )
    .bind(user.id)
    .first();
  if (Number(countRow?.c || 0) >= 15) {
    return fail(400, 'You can save up to 15 job alerts. Remove an older alert first.');
  }

  const id = uuid();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO saved_searches (id, user_id, name, query_json, last_checked_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(id, user.id, name, JSON.stringify(query), now, now)
    .run();

  return json(
    {
      alert: {
        id,
        name,
        query,
        matchCount: 0,
        newCount: 0,
        lastCheckedAt: now,
        createdAt: now,
      },
    },
    201
  );
}

export async function ackAlert({ env, params, user }) {
  if (!user) return fail(401, 'Please sign in to continue.');

  const now = nowIso();
  await env.DB.prepare(
    `UPDATE saved_searches SET last_checked_at = ? WHERE id = ? AND user_id = ?`
  )
    .bind(now, params.id, user.id)
    .run();

  return json({ ok: true, lastCheckedAt: now });
}

export async function deleteAlert({ env, params, user }) {
  if (!user) return fail(401, 'Please sign in to continue.');

  await env.DB.prepare(`DELETE FROM saved_searches WHERE id = ? AND user_id = ?`)
    .bind(params.id, user.id)
    .run();

  return json({ ok: true });
}

/* ------------------------------------------------------------------ */
/* Account Export, Deletion & Job Reporting / Moderation              */
/* ------------------------------------------------------------------ */

export async function exportAccount({ env, user }) {
  if (!user) return fail(401, 'Please sign in to export your data.');

  const [apps, saved, alerts] = await Promise.all([
    env.DB.prepare(
      `SELECT a.id, a.job_id, a.status, a.cover_letter, a.resume_url, a.expected_salary, a.availability, a.created_at, a.updated_at,
              j.title AS job_title, j.company AS job_company
       FROM applications a LEFT JOIN jobs j ON j.id = a.job_id WHERE a.user_id = ? ORDER BY a.created_at DESC`
    ).bind(user.id).all(),
    env.DB.prepare(
      `SELECT s.job_id, s.created_at, j.title, j.company FROM saved_jobs s LEFT JOIN jobs j ON j.id = s.job_id WHERE s.user_id = ?`
    ).bind(user.id).all(),
    env.DB.prepare(
      `SELECT id, name, query_json, last_checked_at, created_at FROM saved_searches WHERE user_id = ?`
    ).bind(user.id).all(),
  ]);

  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.role,
    action: 'account.exported',
    targetType: 'user',
    targetId: user.id,
  });

  return json({
    exportedAt: nowIso(),
    profile: user,
    applications: apps.results || [],
    savedJobs: saved.results || [],
    savedAlerts: alerts.results || [],
  });
}

export async function deleteAccount({ request, env, user }) {
  if (!user) return fail(401, 'Please sign in to delete your account.');

  const body = await jsonBody(request);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) return fail(400, 'Enter your current password to confirm account deletion.');

  const row = await env.DB.prepare(`SELECT password_hash, role FROM users WHERE id = ?`)
    .bind(user.id)
    .first();
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    return fail(400, 'Password is incorrect.');
  }

  if (row.role === 'admin') {
    const admins = await env.DB.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'admin'`).first();
    if (Number(admins?.c || 0) <= 1) {
      return fail(400, 'Cannot delete the sole administrator account.');
    }
  }

  await destroyAllUserSessions(env, user.id);
  await env.DB.prepare(`DELETE FROM users WHERE id = ?`).bind(user.id).run();
  await writeAuditLog(env, {
    actorId: null,
    actorRole: 'system',
    action: 'account.deleted',
    targetType: 'user',
    targetId: user.id,
  });

  return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie(request) });
}

export async function reportJob({ request, env, params, user }) {
  const ip = clientIp(request);
  if (!(await consumeRateLimit(env, 'report', ip, 10, 60 * 60 * 1000))) {
    return fail(429, 'Too many reports submitted recently. Please try again later.');
  }

  const job = await env.DB.prepare(`SELECT id, title FROM jobs WHERE id = ?`).bind(params.id).first();
  if (!job) return fail(404, 'That job listing could not be found.');

  const body = await jsonBody(request);
  const reason = readString(body.reason, 40);
  if (!REPORT_REASONS.includes(reason)) {
    return fail(400, 'Select a valid report reason.');
  }
  const details = readString(body.details, 1000);

  const id = uuid();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO job_reports (id, job_id, user_id, reason, details, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`
  )
    .bind(id, job.id, user?.id || null, reason, details, now, now)
    .run();

  return json({ ok: true, reportId: id }, 201);
}

export async function adminReports({ env, url, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const status = readString(url.searchParams.get('status'), 20);
  const where = status && REPORT_STATUSES.includes(status) ? 'r.status = ?' : '1 = 1';
  const binds = status && REPORT_STATUSES.includes(status) ? [status] : [];

  const rows = await env.DB.prepare(
    `SELECT r.*, j.title AS job_title, j.company AS job_company, j.source AS job_source, j.is_active AS job_active
     FROM job_reports r LEFT JOIN jobs j ON j.id = r.job_id
     WHERE ${where} ORDER BY r.created_at DESC LIMIT 100`
  )
    .bind(...binds)
    .all();

  return json({
    reports: (rows.results || []).map((r) => ({
      id: r.id,
      jobId: r.job_id,
      reason: r.reason,
      details: r.details,
      status: r.status,
      moderatorNote: r.moderator_note,
      reviewedBy: r.reviewed_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      job: r.job_title
        ? { id: r.job_id, title: r.job_title, company: r.job_company, source: r.job_source, isActive: Boolean(r.job_active) }
        : undefined,
    })),
  });
}

export async function adminUpdateReport({ request, env, params, user }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const existing = await env.DB.prepare(`SELECT * FROM job_reports WHERE id = ?`).bind(params.id).first();
  if (!existing) return fail(404, 'Report not found.');

  const body = await jsonBody(request);
  const status = readString(body.status, 20) || 'reviewed';
  if (!REPORT_STATUSES.includes(status)) return fail(400, 'Invalid report status.');
  const moderatorNote = readString(body.moderatorNote, 500);
  const closeJob = Boolean(body.closeJob);
  const now = nowIso();

  await env.DB.prepare(
    `UPDATE job_reports SET status = ?, moderator_note = ?, reviewed_by = ?, updated_at = ? WHERE id = ?`
  )
    .bind(status, moderatorNote, user.id, now, params.id)
    .run();

  if (closeJob) {
    await env.DB.prepare(`UPDATE jobs SET is_active = 0, edited_by_admin = 1, updated_at = ? WHERE id = ?`)
      .bind(now, existing.job_id)
      .run();
  }

  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.role,
    action: 'admin.report_moderated',
    targetType: 'job_report',
    targetId: params.id,
    metadata: { status, closeJob, jobId: existing.job_id },
  });

  return json({ ok: true, status, closedJob: closeJob });
}

export async function adminAuditLogs({ env, user, url }) {
  const denied = requireAdmin(user);
  if (denied) return denied;

  const pageSize = clampInt(url.searchParams.get('pageSize'), 100, 1, 100);
  const cursorCreatedAt = readString(url.searchParams.get('before'), 40);
  const cursorId = readString(url.searchParams.get('beforeId'), 80);
  const cutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
  const cursorClause = cursorCreatedAt && cursorId ? 'AND (created_at, id) < (?, ?)' : '';
  const binds = cursorClause ? [cutoff, cursorCreatedAt, cursorId, pageSize + 1] : [cutoff, pageSize + 1];
  const rows = await env.DB.prepare(
    `SELECT id, actor_id, actor_role, action, target_type, target_id, metadata_json, created_at
     FROM audit_logs WHERE created_at >= ? ${cursorClause}
     ORDER BY created_at DESC, id DESC LIMIT ?`
  ).bind(...binds).all();

  const page = rows.results || [];
  const hasMore = page.length > pageSize;
  if (hasMore) page.pop();
  const last = page.at(-1);

  return json({
    logs: page.map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      actorRole: r.actor_role,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      metadata: (() => {
        try { return JSON.parse(r.metadata_json || '{}'); } catch { return {}; }
      })(),
      createdAt: r.created_at,
    })),
    nextCursor: hasMore && last ? { before: last.created_at, beforeId: last.id } : null,
    retentionDays: 365,
  });
}
