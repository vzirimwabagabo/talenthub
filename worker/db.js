// D1 schema bootstrap. Tables are created on first use so a fresh
// environment (local or hosted) works without a separate migration step.

const SCHEMA_VERSION = '4';

const DDL = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'candidate',
    headline TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    skills TEXT NOT NULL DEFAULT '',
    languages TEXT NOT NULL DEFAULT '',
    cv_data TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    resume_url TEXT NOT NULL DEFAULT '',
    portfolio_url TEXT NOT NULL DEFAULT '',
    linkedin_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    source_id TEXT,
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    company_logo TEXT,
    location TEXT,
    country TEXT NOT NULL DEFAULT '',
    work_mode TEXT NOT NULL DEFAULT 'remote',
    remote INTEGER NOT NULL DEFAULT 0,
    category TEXT,
    employment_type TEXT,
    salary TEXT,
    description TEXT,
    apply_url TEXT,
    tags TEXT,
    refugee_tags TEXT NOT NULL DEFAULT '[]',
    search_text TEXT,
    posted_at TEXT,
    posted_by TEXT,
    edited_by_admin INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (source, source_id)
  )`,
  `CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cover_letter TEXT NOT NULL,
    resume_url TEXT NOT NULL DEFAULT '',
    expected_salary TEXT NOT NULL DEFAULT '',
    availability TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'submitted',
    admin_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (job_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS saved_jobs (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, job_id)
  )`,
  `CREATE TABLE IF NOT EXISTS saved_searches (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    query_json TEXT NOT NULL,
    last_checked_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS job_reports (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    moderator_note TEXT NOT NULL DEFAULT '',
    reviewed_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT,
    actor_role TEXT NOT NULL DEFAULT 'system',
    action TEXT NOT NULL,
    target_type TEXT NOT NULL DEFAULT '',
    target_id TEXT NOT NULL DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_active_posted ON jobs (is_active, posted_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_source ON jobs (source)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_category ON jobs (category)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_work_mode ON jobs (work_mode)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_country ON jobs (country)`,
  `CREATE INDEX IF NOT EXISTS idx_applications_user ON applications (user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_applications_job ON applications (job_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_saved_searches_user ON saved_searches (user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_job_reports_status ON job_reports (status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC)`,
];

let schemaReady = false;

export async function ensureSchema(env) {
  if (schemaReady) return;

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`
  ).run();

  const version = await env.DB.prepare(
    `SELECT value FROM meta WHERE key = 'schema_version'`
  ).first();

  // Always verify required columns once per isolate boot so partial migrations self-heal.
  const jobCols = await env.DB.prepare(`PRAGMA table_info(jobs)`).all();
  if ((jobCols.results || []).length > 0) {
    const jobNames = new Set((jobCols.results || []).map((col) => col.name));
    const alters = [];
    if (!jobNames.has('country')) alters.push(`ALTER TABLE jobs ADD COLUMN country TEXT NOT NULL DEFAULT ''`);
    if (!jobNames.has('work_mode')) alters.push(`ALTER TABLE jobs ADD COLUMN work_mode TEXT NOT NULL DEFAULT 'remote'`);
    if (!jobNames.has('refugee_tags')) alters.push(`ALTER TABLE jobs ADD COLUMN refugee_tags TEXT NOT NULL DEFAULT '[]'`);
    if (!jobNames.has('edited_by_admin')) alters.push(`ALTER TABLE jobs ADD COLUMN edited_by_admin INTEGER NOT NULL DEFAULT 0`);

    const userCols = await env.DB.prepare(`PRAGMA table_info(users)`).all();
    const userNames = new Set((userCols.results || []).map((col) => col.name));
    if (userNames.size > 0) {
      if (!userNames.has('languages')) alters.push(`ALTER TABLE users ADD COLUMN languages TEXT NOT NULL DEFAULT ''`);
      if (!userNames.has('cv_data')) alters.push(`ALTER TABLE users ADD COLUMN cv_data TEXT NOT NULL DEFAULT ''`);
    }

    for (const stmt of alters) {
      await env.DB.prepare(stmt).run();
    }
    if (version?.value === '1') {
      await env.DB.prepare(
        `UPDATE jobs SET work_mode = CASE WHEN remote = 1 THEN 'remote' ELSE 'onsite' END WHERE work_mode = '' OR work_mode IS NULL`
      ).run();
    }
  }

  if (version?.value === SCHEMA_VERSION) {
    await env.DB.batch(DDL.map((statement) => env.DB.prepare(statement)));
    schemaReady = true;
    return;
  }

  await env.DB.batch(DDL.map((statement) => env.DB.prepare(statement)));

  await env.DB.prepare(
    `INSERT INTO meta (key, value) VALUES ('schema_version', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  )
    .bind(SCHEMA_VERSION)
    .run();

  schemaReady = true;
}

export async function getMeta(env, key) {
  const row = await env.DB.prepare(`SELECT value FROM meta WHERE key = ?`).bind(key).first();
  return row?.value ?? null;
}

export async function setMeta(env, key, value) {
  await env.DB.prepare(
    `INSERT INTO meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  )
    .bind(key, String(value))
    .run();
}

export function parseCvData(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function mapUser(row) {
  if (!row) return null;
  const cvData = parseCvData(row.cv_data);
  const hasBuiltCv = Boolean(
    cvData &&
      ((cvData.summary && cvData.summary.trim()) ||
        (Array.isArray(cvData.experience) && cvData.experience.length > 0) ||
        (Array.isArray(cvData.education) && cvData.education.length > 0))
  );
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    headline: row.headline || '',
    bio: row.bio || '',
    location: row.location || '',
    skills: row.skills || '',
    languages: row.languages || '',
    cvData,
    hasBuiltCv,
    phone: row.phone || '',
    resumeUrl: row.resume_url || '',
    portfolioUrl: row.portfolio_url || '',
    linkedinUrl: row.linkedin_url || '',
    createdAt: row.created_at,
  };
}

export function parseTags(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((tag) => typeof tag === 'string').slice(0, 10) : [];
  } catch {
    return [];
  }
}
