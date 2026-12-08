import { neon } from '@neondatabase/serverless';

// Database bootstrap & adapter.
// Uses Neon Postgres (@neondatabase/serverless) when DATABASE_URL is configured,
// and falls back to Cloudflare D1 (env.DB) otherwise.

const SCHEMA_VERSION = '6';

const D1_DDL = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'candidate',
    is_active INTEGER NOT NULL DEFAULT 1,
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
    expires_at TEXT,
    source_verified_at TEXT,
    source_name TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL DEFAULT 'aggregator',
    eligible_countries TEXT NOT NULL DEFAULT '[]',
    eligibility_note TEXT NOT NULL DEFAULT '',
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
  `CREATE INDEX IF NOT EXISTS idx_jobs_expires ON jobs (expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_verified ON jobs (source_verified_at)`,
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

const PG_DDL = D1_DDL.map((stmt) =>
  stmt.replace(/DEFAULT \(datetime\('now'\)\)/g, "DEFAULT (NOW()::text)")
);

function translateSqlForPg(rawSql) {
  let sql = rawSql
    .replace(/\bLIKE\s+\?\s+ESCAPE\s+'\\'/gi, "ILIKE ? ESCAPE '\\'")
    .replace(/\bLIKE\s+\?/gi, 'ILIKE ?')
    .replace(/date\('now',\s*'-60 days'\)/gi, "(NOW() - INTERVAL '60 days')::date")
    .replace(/date\('now',\s*'-365 days'\)/gi, "(NOW() - INTERVAL '365 days')::date")
    .replace(/datetime\('now',\s*'-1 day'\)/gi, "(NOW() - INTERVAL '1 day')")
    .replace(/datetime\('now',\s*'-3 days'\)/gi, "(NOW() - INTERVAL '3 days')")
    .replace(/datetime\('now',\s*'-7 days'\)/gi, "(NOW() - INTERVAL '7 days')")
    .replace(/datetime\('now',\s*'-30 days'\)/gi, "(NOW() - INTERVAL '30 days')")
    .replace(/datetime\('now',\s*'-60 days'\)/gi, "(NOW() - INTERVAL '60 days')")
    .replace(/datetime\('now',\s*'-365 days'\)/gi, "(NOW() - INTERVAL '365 days')")
    .replace(/datetime\('now'\)/gi, 'NOW()')
    .replace(/datetime\(((?:[^()]+|\([^()]*\))+)\)/gi, '($1)::timestamptz')
    .replace(/\bdate\(((?:[^()]+|\([^()]*\))+)\)/gi, '($1)::date');

  // Replace ? placeholders outside single-quoted string literals with $1, $2, ...
  let out = '';
  let idx = 1;
  let inQuote = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (inQuote && sql[i + 1] === "'") {
        out += "''";
        i += 1;
        continue;
      }
      inQuote = !inQuote;
      out += ch;
    } else if (ch === '?' && !inQuote) {
      out += `$${idx}`;
      idx += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function createPgDb(databaseUrl) {
  const sql = neon(databaseUrl);

  function makeStmt(rawSql, params = []) {
    const pgSql = translateSqlForPg(rawSql);
    return {
      pgSql,
      params,
      bind(...args) {
        return makeStmt(rawSql, args);
      },
      async first() {
        const rows = await sql.query(pgSql, params);
        return rows[0] ?? null;
      },
      async all() {
        const rows = await sql.query(pgSql, params);
        return { results: rows };
      },
      async run() {
        const rows = await sql.query(pgSql, params);
        return { results: rows, success: true };
      },
    };
  }

  return {
    isPostgres: true,
    prepare(rawSql) {
      return makeStmt(rawSql, []);
    },
    async batch(statements) {
      if (!statements.length) return [];
      return sql.transaction(statements.map((stmt) => sql.query(stmt.pgSql, stmt.params)));
    },
  };
}

let schemaReady = false;

export async function ensureSchema(env) {
  if (env.DATABASE_URL && !env.DB?.isPostgres) {
    env.DB = createPgDb(env.DATABASE_URL);
  }

  if (schemaReady) return;

  if (env.DB?.isPostgres) {
    // Fresh Worker isolates currently start with an empty in-memory flag. Check
    // the persisted schema version before replaying every idempotent DDL query.
    // On an initialized database this keeps cold-isolate startup to one query.
    const version = await env.DB.prepare(
      `SELECT value FROM meta WHERE key = 'schema_version'`
    ).first().catch(() => null);
    if (version?.value === SCHEMA_VERSION) {
      schemaReady = true;
      return;
    }

    for (const stmt of PG_DDL) {
      if (stmt.startsWith('CREATE INDEX') && stmt.includes('idx_jobs_expires')) {
        await env.DB.prepare(`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS expires_at TEXT`).run();
      }
      if (stmt.startsWith('CREATE INDEX') && stmt.includes('idx_jobs_expires')) {
        await env.DB.prepare(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1`).run();
        await env.DB.prepare(`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS source_verified_at TEXT`).run();
        await env.DB.prepare(`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS source_name TEXT NOT NULL DEFAULT ''`).run();
        await env.DB.prepare(`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'aggregator'`).run();
        await env.DB.prepare(`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS eligible_countries TEXT NOT NULL DEFAULT '[]'`).run();
        await env.DB.prepare(`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS eligibility_note TEXT NOT NULL DEFAULT ''`).run();
        await env.DB.prepare(`UPDATE jobs SET source_name = source WHERE source_name = ''`).run();
      }
      await env.DB.prepare(stmt).run();
    }
    await env.DB.prepare(
      `INSERT INTO meta (key, value) VALUES ('schema_version', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    )
      .bind(SCHEMA_VERSION)
      .run();
    schemaReady = true;
    return;
  }

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`
  ).run();

  const version = await env.DB.prepare(
    `SELECT value FROM meta WHERE key = 'schema_version'`
  ).first();

  const jobCols = await env.DB.prepare(`PRAGMA table_info(jobs)`).all();
  if ((jobCols.results || []).length > 0) {
    const jobNames = new Set((jobCols.results || []).map((col) => col.name));
    const alters = [];
    if (!jobNames.has('country')) alters.push(`ALTER TABLE jobs ADD COLUMN country TEXT NOT NULL DEFAULT ''`);
    if (!jobNames.has('work_mode')) alters.push(`ALTER TABLE jobs ADD COLUMN work_mode TEXT NOT NULL DEFAULT 'remote'`);
    if (!jobNames.has('refugee_tags')) alters.push(`ALTER TABLE jobs ADD COLUMN refugee_tags TEXT NOT NULL DEFAULT '[]'`);
    if (!jobNames.has('edited_by_admin')) alters.push(`ALTER TABLE jobs ADD COLUMN edited_by_admin INTEGER NOT NULL DEFAULT 0`);
    if (!jobNames.has('expires_at')) alters.push(`ALTER TABLE jobs ADD COLUMN expires_at TEXT`);
    if (!jobNames.has('source_verified_at')) alters.push(`ALTER TABLE jobs ADD COLUMN source_verified_at TEXT`);
    if (!jobNames.has('source_name')) alters.push(`ALTER TABLE jobs ADD COLUMN source_name TEXT NOT NULL DEFAULT ''`);
    if (!jobNames.has('source_type')) alters.push(`ALTER TABLE jobs ADD COLUMN source_type TEXT NOT NULL DEFAULT 'aggregator'`);
    if (!jobNames.has('eligible_countries')) alters.push(`ALTER TABLE jobs ADD COLUMN eligible_countries TEXT NOT NULL DEFAULT '[]'`);
    if (!jobNames.has('eligibility_note')) alters.push(`ALTER TABLE jobs ADD COLUMN eligibility_note TEXT NOT NULL DEFAULT ''`);

    const userCols = await env.DB.prepare(`PRAGMA table_info(users)`).all();
    const userNames = new Set((userCols.results || []).map((col) => col.name));
    if (userNames.size > 0) {
      if (!userNames.has('is_active')) alters.push(`ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1`);
      if (!userNames.has('languages')) alters.push(`ALTER TABLE users ADD COLUMN languages TEXT NOT NULL DEFAULT ''`);
      if (!userNames.has('cv_data')) alters.push(`ALTER TABLE users ADD COLUMN cv_data TEXT NOT NULL DEFAULT ''`);
    }

    for (const stmt of alters) {
      await env.DB.prepare(stmt).run();
    }
    if (alters.length > 0) {
      await env.DB.prepare(`UPDATE jobs SET source_name = source WHERE source_name = ''`).run();
    }
    if (version?.value === '1') {
      await env.DB.prepare(
        `UPDATE jobs SET work_mode = CASE WHEN remote = 1 THEN 'remote' ELSE 'onsite' END WHERE work_mode = '' OR work_mode IS NULL`
      ).run();
    }
  }

  if (version?.value === SCHEMA_VERSION) {
    await env.DB.batch(D1_DDL.map((statement) => env.DB.prepare(statement)));
    schemaReady = true;
    return;
  }

  await env.DB.batch(D1_DDL.map((statement) => env.DB.prepare(statement)));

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
