const DEFAULT_JOB_FEEDS = [
  {
    source: 'Remotive',
    url: 'https://remotive.com/api/remote-jobs',
  },
  {
    source: 'Arbeitnow',
    url: 'https://www.arbeitnow.com/api/job-board-api',
  },
];

function stripHtml(value) {
  if (!value || typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function parseConfiguredFeeds() {
  const raw = process.env.EXTERNAL_JOB_FEEDS || '';
  const urls = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((url) => /^https?:\/\//i.test(url));

  return urls.map((url, index) => ({ source: `Custom ${index + 1}`, url }));
}

function parseLocationParts(locationText) {
  const location = String(locationText || '').trim();
  if (!location) {
    return {
      country: null,
      city: null,
      state: null,
      locations: [],
    };
  }

  const parts = location
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  return {
    country: parts.length > 0 ? parts[parts.length - 1] : null,
    city: parts.length > 1 ? parts[0] : null,
    state: parts.length > 2 ? parts[1] : null,
    locations: [location],
  };
}

function ensureArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function toSalaryRange(item) {
  const min = item.salary_min || item.min_salary || null;
  const max = item.salary_max || item.max_salary || null;

  if (min == null && max == null) return null;

  return {
    min,
    max,
  };
}

function normalizeItem(item, source, index, feedUrl) {
  const title = item.title || item.position || item.job_title || item.name;
  const applyUrl = item.url || item.applyUrl || item.redirect_url || item.link;

  if (!title || !applyUrl) {
    return null;
  }

  const location = item.candidate_required_location || item.location || item.city || 'Remote';
  const company = item.company_name || item.company || item.employer_name || item.org_name || source;
  const description = stripHtml(item.description || item.snippet || item.content || item.summary || '');
  const postedAt = item.publication_date || item.date || item.created_at || item.posted_at || null;
  const updatedAt = item.updated_at || item.last_update || postedAt || null;
  const employmentType = item.job_type || item.employment_type || item.type || null;
  const remote = Boolean(item.remote || /remote/i.test(String(location)));
  const locationParts = parseLocationParts(location);

  return {
    // Existing fields used by the current UI
    id: `${slugify(source)}-${index}-${slugify(title)}`,
    title,
    company,
    location,
    description,
    applyUrl,
    category: 'job',
    source,
    remote,
    postedAt,

    // Data collection fields requested
    employmentType,
    numberOfApplicants: item.applicants_count || item.number_of_applicants || null,
    functions: ensureArray(item.functions || item.roles || item.tags),
    departmentAndManagementLevel: item.department_and_management_level || item.seniority || item.level || null,
    decisionMakerStatus: item.decision_maker_status || null,
    country: locationParts.country,
    city: locationParts.city,
    state: locationParts.state,
    companyHeadquartersLocation: item.company_headquarters || item.headquarters_location || null,
    salaryType: item.salary_type || null,
    salaryRange: toSalaryRange(item),
    currency: item.salary_currency || item.currency || null,
    jobStatus: item.job_status || 'open',
    jobSourceInformation: {
      source,
      endpoint: feedUrl,
      sourceId: item.id || item.job_id || null,
    },
    creationDate: postedAt,
    lastUpdateDate: updatedAt,
    uniqueSourceLink: applyUrl,
    mainCompanyInformation: {
      name: company,
      website: item.company_website || item.company_url || null,
      description: stripHtml(item.company_description || ''),
      industry: item.industry || null,
      size: item.company_size || null,
    },
    locations: locationParts.locations,
    funding: {
      stage: item.funding_stage || null,
      total: item.funding_total || null,
      currency: item.funding_currency || null,
    },
    technologiesUsed: ensureArray(item.technologies || item.tech_stack || item.skills),
    companyKeywords: ensureArray(item.company_keywords || item.keywords),
    recruiter: {
      name: item.recruiter_name || item.contact_name || null,
      email: item.recruiter_email || item.contact_email || null,
      profile: item.recruiter_profile || null,
    },
  };
}

function extractItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.jobs)) return payload.jobs;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

async function fetchJson(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function getExternalJobs() {
  const configuredFeeds = [...DEFAULT_JOB_FEEDS, ...parseConfiguredFeeds()];

  const results = await Promise.allSettled(
    configuredFeeds.map(async (feed) => {
      const payload = await fetchJson(feed.url);
      const items = extractItems(payload);
      return items
        .map((item, index) => normalizeItem(item, feed.source, index, feed.url))
        .filter(Boolean);
    })
  );

  const jobs = results
    .flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
    .filter(Boolean)
    .filter((job, index, list) => list.findIndex((item) => item.uniqueSourceLink === job.uniqueSourceLink) === index);

  return jobs.slice(0, 24);
}

module.exports = {
  getExternalJobs,
};
