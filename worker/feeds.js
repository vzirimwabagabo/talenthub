// Normalizes live listings from public job APIs and RSS feeds into one shape.
// Sources are credited in the UI and every listing links to its original posting.

// --- Global remote feeds ---
const REMOTE_FEEDS = [
  { source: 'remotive', label: 'Remotive', kind: 'json', url: 'https://remotive.com/api/remote-jobs?limit=80' },
  { source: 'jobicy', label: 'Jobicy', kind: 'jobicy_xml', url: 'https://jobicy.com/feed/newjobs' },
  { source: 'arbeitnow', label: 'Arbeitnow', kind: 'json', url: 'https://www.arbeitnow.com/api/job-board-api' },
  { source: 'remoteok', label: 'RemoteOK', kind: 'remoteok', url: 'https://remoteok.com/api' },
  { source: 'himalayas', label: 'Himalayas', kind: 'himalayas', url: 'https://himalayas.app/jobs/api?limit=60' },
  { source: 'weworkremotely', label: 'WeWorkRemotely', kind: 'rss', url: 'https://weworkremotely.com/remote-jobs.rss' },
  { source: 'workingnomads', label: 'Working Nomads', kind: 'workingnomads', url: 'https://www.workingnomads.com/api/exposed_jobs/' },
];

// --- Rwanda & East Africa feeds ---
// Mucuruzi.com is Rwanda's most popular job aggregator (WordPress REST API).
// Categories: 2 = Job, 548 = Internship, 2398 = Consultant.
const RWANDA_FEEDS = [
  {
    source: 'mucuruzi',
    label: 'Mucuruzi (Rwanda)',
    kind: 'mucuruzi',
    url: 'https://www.mucuruzi.com/wp-json/wp/v2/posts?categories=2,548,2398&per_page=100&orderby=date&order=desc&_fields=id,link,title,excerpt,date,categories',
  },
];

const BASE_FEEDS = [...REMOTE_FEEDS, ...RWANDA_FEEDS];

const CATEGORY_LABELS = {
  'software-dev': 'Software Development',
  'customer-support': 'Customer Support',
  'design': 'Design',
  'marketing': 'Marketing',
  'sales': 'Sales',
  'product': 'Product',
  'data': 'Data',
  'devops-sysadmin': 'DevOps',
  'finance-legal': 'Finance & Legal',
  'human-resources': 'Human Resources',
  'qa': 'Quality Assurance',
  'writing': 'Writing',
  'management and finance': 'Management & Finance',
  'all-others': 'Other',
};

const COUNTRY_PATTERNS = [
  ['Rwanda', /\b(rwanda|kigali|bugesera|kirehe|nyamagabe|gisenyi|huye|musanze|rubavu)\b/i],
  ['Kenya', /\b(kenya|nairobi|mombasa|kakuma|dadaab)\b/i],
  ['Uganda', /\b(uganda|kampala|entebbe|nakivale)\b/i],
  ['Tanzania', /\b(tanzania|dar es salaam|arusha|dodoma)\b/i],
  ['Burundi', /\b(burundi|bujumbura|gitega)\b/i],
  ['DR Congo', /\b(congo|kinshasa|goma|bukavu|drc)\b/i],
  ['Ethiopia', /\b(ethiopia|addis ababa)\b/i],
  ['South Africa', /\b(south africa|cape town|johannesburg)\b/i],
  ['Nigeria', /\b(nigeria|lagos|abuja)\b/i],
  ['Germany', /\b(germany|berlin|munich|münchen|hamburg|frankfurt|deutschland)\b/i],
  ['United Kingdom', /\b(united kingdom|uk only|london|manchester|england|scotland)\b/i],
  ['United States', /\b(united states|usa|us only|u\.s\.|new york|san francisco|austin)\b/i],
  ['Canada', /\b(canada|toronto|vancouver|montreal)\b/i],
  ['France', /\b(france|paris|lyon)\b/i],
  ['Netherlands', /\b(netherlands|amsterdam|rotterdam)\b/i],
  ['Europe', /\b(europe|eu only|emea)\b/i],
  ['Worldwide', /\b(worldwide|anywhere|global|remote|international)\b/i],
];

const ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&#x27;': "'",
  '&nbsp;': ' ',
  '&rsquo;': '\u2019',
  '&lsquo;': '\u2018',
  '&ldquo;': '\u201c',
  '&rdquo;': '\u201d',
  '&mdash;': '\u2014',
  '&ndash;': '\u2013',
  '&hellip;': '\u2026',
};

export function stripHtml(value) {
  if (!value) return '';
  return String(value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/&[a-z#0-9]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\u2022 ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeCategory(value, fallbackTags = []) {
  const raw = String(value || fallbackTags[0] || 'General').trim();
  if (!raw) return 'General';
  const mapped = CATEGORY_LABELS[raw.toLowerCase()];
  if (mapped) return mapped;
  return raw
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .slice(0, 60);
}

function normalizeDate(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    const ms = value > 1e12 ? value : value * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  const text = String(value).trim();
  if (!text) return null;
  const withZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(text) ? `${text}Z` : text;
  const date = new Date(withZone);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
  sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

function toEndOfDayIso(year, monthIndex, day) {
  if (year < 2020 || year > 2035 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, monthIndex, day, 23, 59, 59));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function normalizeDeadline(value) {
  if (!value) return null;
  if (typeof value === 'number') return normalizeDate(value);
  const text = String(value).trim();
  if (!text) return null;

  // DD.MM.YYYY (Jobicy) or DD/MM/YYYY
  let m = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return toEndOfDayIso(Number(m[3]), Number(m[2]) - 1, Number(m[1]));

  // YYYY-MM-DD (date only -> end of day UTC)
  m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return toEndOfDayIso(Number(m[1]), Number(m[2]) - 1, Number(m[3]));

  // DD Month YYYY (e.g. 27 May 2026, 13th May, 2026)
  m = text.match(/(\d{1,2})(?:st|nd|rd|th)?[\s,-]+([a-z]{3,9})[\s,-]+(\d{4})/i);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) {
    return toEndOfDayIso(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]));
  }

  // Month DD, YYYY (e.g. May 27, 2026)
  m = text.match(/([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})/i);
  if (m && MONTHS[m[1].toLowerCase()] !== undefined) {
    return toEndOfDayIso(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2]));
  }

  return normalizeDate(text);
}

export function extractDeadlineFromText(text) {
  if (!text) return null;
  const str = String(text);
  const patterns = [
    /(?:deadline|closing\s*(?:date|on)|applications?\s*close(?:\s*on)?|apply\s*(?:before|by)|valid\s*through|expires?)[:\s-]+([^\n()|;]{4,45})/i,
    /deadline-(\d{1,2}-[a-z]{3,9}-\d{4})/i,
  ];
  for (const re of patterns) {
    const match = str.match(re);
    if (match) {
      const parsed = normalizeDeadline(match[1].replace(/-/g, ' ').trim());
      if (parsed) return parsed;
    }
  }
  return null;
}

function asArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((item) => item.trim()).filter(Boolean);
  return [];
}

function joinSalary(item) {
  if (item.salary && typeof item.salary === 'string') return item.salary.slice(0, 120);
  const min = item.annualSalaryMin ?? item.salary_min ?? item.minSalary;
  const max = item.annualSalaryMax ?? item.salary_max ?? item.maxSalary;
  if (!min && !max) return '';
  const currency = item.salaryCurrency || item.currency || '';
  const period = item.salaryPeriod || '';
  const format = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString('en-US') : String(value);
  };
  const range = min && max ? `${format(min)} - ${format(max)}` : format(min || max);
  return `${currency ? `${currency} ` : ''}${range}${period ? ` / ${period}` : ''}`.slice(0, 120);
}

function inferWorkMode(source, item, title, location, description) {
  const combined = `${title} ${location} ${(description || '').slice(0, 600)}`.toLowerCase();
  if (/\bhybrid\b/.test(combined)) return 'hybrid';
  if (
    source === 'remotive' ||
    source === 'jobicy' ||
    source === 'remoteok' ||
    source === 'weworkremotely' ||
    source === 'workingnomads' ||
    source === 'himalayas'
  ) {
    return 'remote';
  }
  // Rwanda/Africa on-site feeds — default to onsite unless explicitly remote
  if (source === 'mucuruzi' || source === 'jobinrwanda' || source === 'ngojobsafrica' || source === 'devnetjobs' || source === 'reliefweb_global') {
    if (Boolean(item.remote) || /\b(remote|work from home|wfh|home.?based)\b/i.test(combined)) return 'remote';
    return 'onsite';
  }
  if (Boolean(item.remote) || /\b(remote|anywhere|worldwide|work from home|telecommute)\b/i.test(combined)) {
    return 'remote';
  }
  return 'onsite';
}

function inferCountry(location, item) {
  const explicit = item.country_name || item.country;
  if (explicit && typeof explicit === 'string' && explicit.trim()) {
    return explicit.trim().slice(0, 60);
  }
  const loc = String(location || '').trim();
  for (const [country, regex] of COUNTRY_PATTERNS) {
    if (regex.test(loc)) return country;
  }
  return loc ? loc.slice(0, 60) : 'Worldwide';
}

function inferRefugeeTags({ source, title, location, country, workMode, category, tags, description }) {
  const result = new Set();
  const text = `${title} ${location} ${category} ${tags.join(' ')} ${(description || '').slice(0, 1500)}`.toLowerCase();

  // Rwanda Priority — includes all Rwanda/East Africa sourced jobs
  if (
    source === 'mucuruzi' ||
    source === 'jobinrwanda' ||
    country === 'Rwanda' ||
    /\b(rwanda|kigali|east africa)\b/i.test(text)
  ) {
    result.add('Rwanda Priority');
  }
  // East Africa Priority (broader tag)
  if (
    source === 'ngojobsafrica' ||
    source === 'devnetjobs' ||
    ['Kenya', 'Uganda', 'Tanzania', 'Burundi', 'DR Congo', 'Ethiopia'].includes(country)
  ) {
    result.add('East Africa');
  }
  if (
    workMode === 'remote' &&
    (country === 'Worldwide' || /\b(worldwide|anywhere|global|no location|international)\b/i.test(`${location} ${country}`))
  ) {
    result.add('No Location Barrier');
  }
  if (
    source === 'reliefweb' ||
    source === 'reliefweb_global' ||
    source === 'ngojobsafrica' ||
    source === 'devnetjobs' ||
    source === 'idealist' ||
    /\b(unhcr|unicef|undp|wfp|iom|ngo|humanitarian|refugee|relief|nonprofit|non-profit|development aid)\b/i.test(text)
  ) {
    result.add('NGO & Humanitarian');
  }
  if (/\b(junior|entry[\s-]?level|associate|intern|internship|graduate|trainee|assistant)\b/i.test(text)) {
    result.add('Entry-Level Friendly');
  }
  if (/\b(customer support|support specialist|data entry|virtual assistant|moderator|operations|coordinator)\b/i.test(text)) {
    result.add('Support & Operations');
  }
  if (/\b(french|français|swahili|kiswahili|kinyarwanda|arabic|bilingual|multilingual|translator|interpreter)\b/i.test(text)) {
    result.add('Multilingual');
  }

  return Array.from(result).slice(0, 6);
}

function normalizeItem(source, item, index) {
  const title = String(item.title || item.position || item.job_title || '').trim();
  const applyUrl = item.url || item.apply_url || item.redirect_url || item.applicationLink || item.guid || item.link || '';
  const company = String(item.company_name || item.companyName || item.company || item.employer_name || '').trim();

  if (!title || !company || !applyUrl) return null;

  const rawLocation = Array.isArray(item.locationRestrictions) && item.locationRestrictions.length > 0
    ? item.locationRestrictions.join(', ')
    : item.candidate_required_location || item.jobGeo || item.region || item.location || item.city || 'Worldwide';
  const location = String(rawLocation || 'Worldwide').trim() || 'Worldwide';

  const tags = asArray(
    item.tags?.length
      ? item.tags
      : item.categories?.length
        ? item.categories
        : item.jobIndustry?.length
          ? item.jobIndustry
          : item.skills?.length
            ? item.skills
            : item.jobLevel
  )
    .map((tag) => String(tag).replace(/-/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 8);

  const description = stripHtml(
    item.description || item.jobDescription || item.jobExcerpt || item.excerpt || item.content || ''
  ).slice(0, 9000);
  const sourceId = String(item.id ?? item.slug ?? item.guid ?? `${title}-${company}-${index}`).slice(0, 120);
  const employmentType = String(
    item.job_type || item.employmentType || item.jobType?.[0] || item.job_types?.[0] || item.type || ''
  )
    .replace(/_/g, ' ')
    .trim()
    .slice(0, 60);

  const workMode = inferWorkMode(source, item, title, location, description);
  const remote = workMode === 'remote';
  const country = inferCountry(location, item);
  const category = normalizeCategory(item.category || item.category_name, tags);
  const refugeeTags = inferRefugeeTags({
    source,
    title,
    location,
    country,
    workMode,
    category,
    tags,
    description,
  });

  const postedAt = normalizeDate(
    item.publication_date || item.pubDate || item.pub_date || item.created_at || item.date || item.epoch
  );
  const expiresAt =
    normalizeDeadline(item.expires_at || item.expiresAt || item.deadline || item.closing_date || item.expire) ||
    extractDeadlineFromText(`${title}\n${description.slice(0, 1200)}`);

  return {
    source,
    sourceId,
    title: title.slice(0, 160),
    company: company.slice(0, 120),
    companyLogo: String(item.company_logo || item.companyLogo || '').slice(0, 500) || null,
    location: location.slice(0, 120),
    country,
    workMode,
    remote,
    category,
    employmentType: employmentType || null,
    salary: joinSalary(item),
    description,
    applyUrl: String(applyUrl).slice(0, 1000),
    tags,
    refugeeTags,
    postedAt,
    expiresAt,
  };
}

function xmlTag(block, tag) {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  if (!match) return '';
  return match[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim();
}

function parseRssItems(xml, source) {
  const items = [];
  const matches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const match of matches) {
    const block = match[1];
    const rawTitle = stripHtml(xmlTag(block, 'title'));
    let company = stripHtml(xmlTag(block, 'company') || xmlTag(block, 'dc:creator'));
    let title = rawTitle;

    if (!company && rawTitle.includes(':')) {
      const colonIdx = rawTitle.indexOf(':');
      company = rawTitle.slice(0, colonIdx).trim();
      title = rawTitle.slice(colonIdx + 1).trim();
    }

    const region = stripHtml(xmlTag(block, 'region'));
    const country = stripHtml(xmlTag(block, 'country'));
    const location = [country, region].filter(Boolean).join(', ') || 'Worldwide';

    items.push({
      id: xmlTag(block, 'guid') || xmlTag(block, 'link'),
      title,
      company: company || 'Remote Employer',
      url: xmlTag(block, 'link') || xmlTag(block, 'guid'),
      location,
      country,
      category: stripHtml(xmlTag(block, 'category')),
      type: stripHtml(xmlTag(block, 'type')),
      skills: stripHtml(xmlTag(block, 'skills')),
      description: xmlTag(block, 'description'),
      pubDate: xmlTag(block, 'pubDate'),
      remote: source === 'weworkremotely',
    });
  }
  return items.slice(0, 80);
}

function parseJobicyDate(raw) {
  const match = String(raw || '').trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return raw || null;
  return `${match[3]}-${match[2]}-${match[1]}T00:00:00Z`;
}

function parseJobicyXml(xml) {
  const items = [];
  const matches = xml.matchAll(/<job(?:\s+id="([^"]*)")?[^>]*>([\s\S]*?)<\/job>/gi);
  for (const match of matches) {
    const idAttr = match[1] || '';
    const block = match[2];
    const title = stripHtml(xmlTag(block, 'name'));
    const link = stripHtml(xmlTag(block, 'link'));
    const company = stripHtml(xmlTag(block, 'company')) || 'Remote Employer';
    if (!title || !link) continue;

    items.push({
      id: idAttr || link,
      title,
      company,
      company_logo: stripHtml(xmlTag(block, 'company_logo')),
      url: link,
      location: stripHtml(xmlTag(block, 'region')) || 'Worldwide',
      category: stripHtml(xmlTag(block, 'category')) || 'Remote',
      job_type: stripHtml(xmlTag(block, 'jobtype')),
      description: xmlTag(block, 'description'),
      pubDate: parseJobicyDate(stripHtml(xmlTag(block, 'pubdate'))),
      expires_at: normalizeDeadline(stripHtml(xmlTag(block, 'expire'))),
      remote: true,
    });
  }
  return items.slice(0, 80);
}

// ---------------------------------------------------------------------------
// Rwanda / East Africa normalizers
// ---------------------------------------------------------------------------

/**
 * Mucuruzi.com — WordPress REST API posts.
 * Titles follow the pattern: "Job Title at Company Name (Deadline: DD Month YYYY)"
 * We parse company from title and strip the deadline suffix.
 */
function normalizeMucuruzi(posts) {
  const jobs = [];
  for (const post of posts) {
    const rawTitle = stripHtml(post.title?.rendered || '');
    if (!rawTitle) continue;

    // Skip posts that are clearly news/articles (heuristic: no company pattern)
    // Pattern 1: "Title at Company (Deadline …)" or "Title at Company: Deadline …"
    // Pattern 2: "Title | Company" (alternative separator)
    let title = rawTitle;
    let company = '';

    // Try "(Deadline …)" strip first
    title = title.replace(/\s*[\(（]\s*deadline[:\s][^)）]{0,60}[\)）]/i, '').trim();

    // Extract company from "at <Company>" pattern
    const atMatch = title.match(/^(.+?)\s+at\s+(.+?)(?:\s*[:(|].*)?$/i);
    if (atMatch) {
      title = atMatch[1].trim();
      company = atMatch[2].trim().replace(/[:(|].*/, '').trim();
    } else {
      // Try pipe separator "Title | Company"
      const pipeMatch = title.match(/^(.+?)\s*[|]\s*(.+)$/);
      if (pipeMatch) {
        title = pipeMatch[1].trim();
        company = pipeMatch[2].trim();
      }
    }

    // Skip if no company found — likely a news article not a job listing
    if (!company) continue;

    const excerpt = stripHtml(post.excerpt?.rendered || '').slice(0, 1500);
    const link = post.link || `https://www.mucuruzi.com/?p=${post.id}`;
    const expiresAt =
      extractDeadlineFromText(rawTitle) ||
      extractDeadlineFromText(link) ||
      extractDeadlineFromText(excerpt);

    jobs.push({
      id: String(post.id),
      title,
      company: company.slice(0, 120),
      url: link,
      location: 'Kigali, Rwanda',
      country: 'Rwanda',
      category: 'Rwanda Jobs',
      description: excerpt,
      publication_date: post.date || null,
      expires_at: expiresAt,
      remote: /remote|work from home|wfh/i.test(`${title} ${excerpt}`),
    });
  }
  return jobs;
}

/**
 * JobInRwanda.com — WordPress REST API posts.
 * Titles are usually plain: "Human Resource Manager at XYZ Company"
 */
function normalizeJobInRwanda(posts) {
  const jobs = [];
  for (const post of posts) {
    const rawTitle = stripHtml(post.title?.rendered || '');
    if (!rawTitle) continue;

    let title = rawTitle;
    let company = '';

    // Strip deadline patterns
    title = title.replace(/\s*[\(（][^)）]{0,80}[\)）]\s*$/, '').trim();

    // "Title at Company"
    const atMatch = title.match(/^(.+?)\s+at\s+(.+)$/i);
    if (atMatch) {
      title = atMatch[1].trim();
      company = atMatch[2].replace(/[:(|].*/, '').trim();
    } else {
      // "Title – Company" or "Title - Company"
      const dashMatch = title.match(/^(.+?)\s+[-–]\s+(.+)$/);
      if (dashMatch) {
        title = dashMatch[1].trim();
        company = dashMatch[2].trim();
      }
    }

    if (!company) continue; // Skip non-job posts

    const excerpt = stripHtml(post.excerpt?.rendered || '').slice(0, 1500);
    const link = post.link || `https://www.jobinrwanda.com/?p=${post.id}`;

    jobs.push({
      id: `jir-${post.id}`,
      title,
      company: company.slice(0, 120),
      url: link,
      location: 'Rwanda',
      country: 'Rwanda',
      category: 'Rwanda Jobs',
      description: excerpt,
      publication_date: post.date || null,
      remote: /remote|work from home|wfh/i.test(`${title} ${excerpt}`),
    });
  }
  return jobs;
}

/**
 * Idealist.org public listing API for Africa nonprofit/NGO jobs.
 */
function normalizeIdealist(payload) {
  const listings = Array.isArray(payload?.results) ? payload.results
    : Array.isArray(payload?.listings) ? payload.listings
    : Array.isArray(payload) ? payload : [];

  return listings.map((item) => ({
    id: item.id || item.slug,
    title: item.title || item.name || '',
    company: item.organization?.name || item.organizationName || 'Nonprofit Organization',
    url: item.url || item.canonicalUrl || `https://www.idealist.org/en/job/${item.id}`,
    location: [item.city, item.country].filter(Boolean).join(', ') || 'Africa',
    country: item.country || '',
    category: item.type || 'Nonprofit & NGO',
    description: item.description || item.body || '',
    publication_date: item.publishedAt || item.createdAt || null,
    remote: Boolean(item.isRemote) || /remote/i.test(item.locationType || ''),
  }));
}

function normalizeReliefWeb(payload) {
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  return rows.map((entry) => {
    const f = entry.fields || {};
    const countries = Array.isArray(f.country) ? f.country.map((c) => c.name).filter(Boolean) : [];
    const cities = Array.isArray(f.city) ? f.city.map((c) => c.name).filter(Boolean) : [];
    const orgs = Array.isArray(f.source) ? f.source.map((s) => s.shortname || s.name).filter(Boolean) : [];
    const types = Array.isArray(f.type) ? f.type.map((t) => t.name).filter(Boolean) : [];
    const location = [...cities, ...countries].join(', ') || 'Rwanda';
    return {
      id: entry.id,
      title: f.title,
      company: orgs[0] || 'Humanitarian Organization',
      url: f.url,
      location,
      country: countries[0] || '',
      category: f.theme?.[0]?.name || 'Humanitarian & NGO',
      employment_type: types[0] || '',
      description: f.body || f.how_to_apply || '',
      publication_date: f.date?.created || f.date?.changed,
      expires_at: f.date?.closing || null,
      remote: /remote|home-based/i.test(`${f.title || ''} ${location}`),
    };
  });
}

async function fetchFeed(feed) {
  const controller = new AbortController();
  const isXml = feed.kind === 'rss' || feed.kind === 'jobicy_xml';
  const timeout = setTimeout(() => controller.abort(), isXml ? 22000 : 15000);

  try {
    const response = await fetch(feed.url, {
      signal: controller.signal,
      headers: {
        accept: isXml ? 'application/xml,text/xml' : 'application/json',
        'user-agent': 'TalentHub/2.0 (+job aggregation; contact site owner)',
      },
    });
    if (!response.ok) throw new Error(`Feed responded with HTTP ${response.status}`);

    let items = [];
    if (feed.kind === 'rss') {
      const xml = await response.text();
      items = parseRssItems(xml, feed.source);
    } else if (feed.kind === 'jobicy_xml') {
      const xml = await response.text();
      items = parseJobicyXml(xml);
    } else {
      const payload = await response.json();
      if (feed.kind === 'remoteok') {
        items = Array.isArray(payload) ? payload.slice(1, 81) : [];
      } else if (feed.kind === 'himalayas') {
        items = Array.isArray(payload?.jobs) ? payload.jobs : [];
      } else if (feed.kind === 'workingnomads') {
        items = Array.isArray(payload) ? payload.slice(0, 60) : [];
      } else if (feed.kind === 'reliefweb') {
        items = normalizeReliefWeb(payload);
      } else if (feed.kind === 'mucuruzi') {
        const rawPosts = Array.isArray(payload) ? payload : [];
        const nowMs = Date.now();
        return normalizeMucuruzi(rawPosts)
          .map((item, i) => normalizeItem(feed.source, item, i))
          .filter((job) => job && (!job.expiresAt || Date.parse(job.expiresAt) >= nowMs));
      } else if (feed.kind === 'jobinrwanda') {
        const rawPosts = Array.isArray(payload) ? payload : [];
        const nowMs = Date.now();
        return normalizeJobInRwanda(rawPosts)
          .map((item, i) => normalizeItem(feed.source, item, i))
          .filter((job) => job && (!job.expiresAt || Date.parse(job.expiresAt) >= nowMs));
      } else if (feed.kind === 'idealist') {
        items = normalizeIdealist(payload);
      } else {
        items = Array.isArray(payload)
          ? payload
          : Array.isArray(payload.jobs)
            ? payload.jobs
            : Array.isArray(payload.data)
              ? payload.data
              : Array.isArray(payload.results)
                ? payload.results
                : [];
      }
    }

    const nowMs = Date.now();
    const jobs = items
      .map((item, index) => normalizeItem(feed.source, item, index))
      .filter((job) => job && (!job.expiresAt || Date.parse(job.expiresAt) >= nowMs));

    if (items.length === 0) throw new Error('Feed returned no usable listings');
    return jobs;
  } finally {
    clearTimeout(timeout);
  }
}

export function getActiveFeeds(env) {
  const feeds = [...BASE_FEEDS];
  const rwApp = typeof env?.RELIEFWEB_APPNAME === 'string' ? env.RELIEFWEB_APPNAME.trim() : '';
  if (rwApp) {
    const app = encodeURIComponent(rwApp);
    // ReliefWeb filter syntax: use operator=OR to match any of the East Africa ISO3 codes
    const fields = [
      'title', 'url', 'date', 'country', 'city', 'source', 'type', 'theme', 'body', 'how_to_apply',
    ].map((f) => `fields[include][]=${f}`).join('&');
    feeds.push({
      source: 'reliefweb',
      label: 'ReliefWeb (Rwanda & East Africa)',
      kind: 'reliefweb',
      url: `https://api.reliefweb.int/v2/jobs?appname=${app}&limit=50&preset=latest&filter[operator]=OR&filter[conditions][0][field]=country.iso3&filter[conditions][0][value]=RWA&filter[conditions][1][field]=country.iso3&filter[conditions][1][value]=UGA&filter[conditions][2][field]=country.iso3&filter[conditions][2][value]=KEN&filter[conditions][3][field]=country.iso3&filter[conditions][3][value]=BDI&filter[conditions][4][field]=country.iso3&filter[conditions][4][value]=TZA&filter[conditions][5][field]=country.iso3&filter[conditions][5][value]=COD&${fields}`,
    });
  }
  return feeds;
}

export async function fetchAllJobs(env) {
  const feeds = getActiveFeeds(env);
  const results = await Promise.allSettled(feeds.map((feed) => fetchFeed(feed)));
  const jobs = [];
  const sources = [];
  const errors = [];

  results.forEach((result, index) => {
    const feed = feeds[index];
    if (result.status === 'fulfilled') {
      jobs.push(...result.value);
      sources.push({ source: feed.source, label: feed.label, count: result.value.length });
    } else {
      errors.push({ source: feed.source, label: feed.label, message: String(result.reason?.message || result.reason) });
      sources.push({ source: feed.source, label: feed.label, count: 0 });
    }
  });

  const seen = new Set();
  const unique = jobs.filter((job) => {
    const key = `${job.source}:${job.sourceId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return { jobs: unique, sources, errors };
}

export { BASE_FEEDS as FEEDS };
