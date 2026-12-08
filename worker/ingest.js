import { fetchAllJobs } from './feeds.js';
import { setMeta } from './db.js';

const INSERT_JOB = `INSERT INTO jobs (
  id, source, source_id, title, company, company_logo, location, country, work_mode, remote,
  category, employment_type, salary, description, apply_url, tags, refugee_tags, search_text,
  posted_at, expires_at, source_verified_at, source_name, source_type, eligible_countries, eligibility_note,
  is_active, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
ON CONFLICT(source, source_id) DO UPDATE SET
  title = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.title ELSE excluded.title END,
  company = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.company ELSE excluded.company END,
  company_logo = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.company_logo ELSE excluded.company_logo END,
  location = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.location ELSE excluded.location END,
  country = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.country ELSE excluded.country END,
  work_mode = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.work_mode ELSE excluded.work_mode END,
  remote = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.remote ELSE excluded.remote END,
  category = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.category ELSE excluded.category END,
  employment_type = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.employment_type ELSE excluded.employment_type END,
  salary = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.salary ELSE excluded.salary END,
  description = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.description ELSE excluded.description END,
  apply_url = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.apply_url ELSE excluded.apply_url END,
  tags = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.tags ELSE excluded.tags END,
  refugee_tags = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.refugee_tags ELSE excluded.refugee_tags END,
  search_text = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.search_text ELSE excluded.search_text END,
  posted_at = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.posted_at ELSE excluded.posted_at END,
  expires_at = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.expires_at ELSE excluded.expires_at END,
  source_verified_at = excluded.source_verified_at,
  source_name = excluded.source_name,
  source_type = excluded.source_type,
  eligible_countries = excluded.eligible_countries,
  eligibility_note = excluded.eligibility_note,
  is_active = CASE WHEN jobs.edited_by_admin = 1 THEN jobs.is_active ELSE 1 END,
  updated_at = excluded.updated_at`;

function buildStatement(env, job) {
  const now = new Date().toISOString();
  const id = `${job.source}:${job.sourceId}`;
  const searchText = [
    job.title,
    job.company,
    job.location,
    job.country,
    job.workMode,
    job.category,
    job.employmentType,
    job.salary,
    job.tags.join(' '),
    (job.refugeeTags || []).join(' '),
    (job.description || '').slice(0, 2500),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .slice(0, 4000);

  return env.DB.prepare(INSERT_JOB).bind(
    id,
    job.source,
    job.sourceId,
    job.title,
    job.company,
    job.companyLogo,
    job.location,
    job.country || '',
    job.workMode || (job.remote ? 'remote' : 'onsite'),
    job.remote ? 1 : 0,
    job.category,
    job.employmentType,
    job.salary,
    job.description,
    job.applyUrl,
    JSON.stringify(job.tags),
    JSON.stringify(job.refugeeTags || []),
    searchText,
    job.postedAt,
    job.expiresAt || null,
    now,
    job.sourceName || job.source,
    job.sourceType || 'aggregator',
    JSON.stringify(job.eligibleCountries || []),
    job.eligibilityNote || '',
    now,
    now
  );
}

export async function refreshJobs(env) {
  const startedAt = Date.now();
  await setMeta(env, 'last_ingest_attempt', new Date().toISOString());
  const { jobs, sources, errors } = await fetchAllJobs(env);

  for (let index = 0; index < jobs.length; index += 40) {
    const chunk = jobs.slice(index, index + 40);
    await env.DB.batch(chunk.map((job) => buildStatement(env, job)));
  }

  // Immediately deactivate any listing whose application deadline has passed
  await env.DB.prepare(
    `UPDATE jobs SET is_active = 0
     WHERE expires_at IS NOT NULL
       AND datetime(expires_at) < datetime('now')`
  ).run();

  // A successful feed refresh is the freshness signal. Hide externally sourced
  // jobs after 72 hours without source confirmation, regardless of the feed region.
  await env.DB.prepare(
    `UPDATE jobs SET is_active = 0
     WHERE source != 'internal'
       AND (source_verified_at IS NULL OR datetime(source_verified_at) < datetime('now', '-3 days'))`
  ).run();

  // Without an employer-provided closing date, retain a role for at most 30 days
  // from its source publication date (or first import when no date is available).
  await env.DB.prepare(
    `UPDATE jobs SET is_active = 0
     WHERE source != 'internal' AND expires_at IS NULL
       AND datetime(COALESCE(posted_at, created_at)) < datetime('now', '-30 days')`
  ).run();

  const summary = {
    at: new Date().toISOString(),
    fetched: jobs.length,
    sources,
    errors,
    durationMs: Date.now() - startedAt,
  };

  await setMeta(env, 'last_ingest', JSON.stringify(summary));
  return summary;
}
