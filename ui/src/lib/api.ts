import { useEffect, useState } from "react";

export type CvExperience = {
  role: string;
  company: string;
  period: string;
  details: string;
};

export type CvEducation = {
  degree: string;
  school: string;
  year: string;
};

export type CvData = {
  summary: string;
  experience: CvExperience[];
  education: CvEducation[];
  certifications: string[];
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: "candidate" | "admin";
  headline: string;
  bio: string;
  location: string;
  skills: string;
  languages: string;
  cvData: CvData | null;
  hasBuiltCv: boolean;
  phone: string;
  resumeUrl: string;
  portfolioUrl: string;
  linkedinUrl: string;
  createdAt: string;
};

export type RecommendedJob = Job & {
  matchScore: number;
  matchReasons: string[];
};

export type SavedAlert = {
  id: string;
  name: string;
  query: Partial<JobQuery>;
  matchCount: number;
  newCount: number;
  lastCheckedAt: string;
  createdAt: string;
};

export type WorkMode = "remote" | "hybrid" | "onsite";

export type Job = {
  id: string;
  title: string;
  company: string;
  companyLogo: string | null;
  location: string;
  country: string;
  workMode: WorkMode;
  remote: boolean;
  category: string;
  employmentType: string | null;
  salary: string;
  description: string;
  applyUrl: string | null;
  tags: string[];
  refugeeTags: string[];
  source: string;
  sourceName: string;
  sourceType: "aggregator" | "employer_direct" | "government_direct" | "internal";
  sourceVerifiedAt: string | null;
  eligibleCountries: string[];
  eligibilityNote: string;
  postedAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
};

export type ApplicationStatus =
  | "submitted"
  | "reviewing"
  | "interview"
  | "offer"
  | "rejected"
  | "withdrawn";

export type Application = {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  coverLetter: string;
  resumeUrl: string;
  expectedSalary: string;
  availability: string;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
  job?: {
    id: string;
    title: string;
    company: string;
    location: string;
    isActive: boolean;
    source: string;
    applyUrl: string | null;
  };
  applicant?: {
    id: string;
    name: string;
    email: string;
    headline: string;
  };
};

export type Stats = {
  activeJobs: number;
  companies: number;
  applications: number;
  candidates: number;
};

export type JobFilters = {
  categories: { value: string; count: number }[];
  types: { value: string; count: number }[];
  sources: { value: string; count: number }[];
  workModes: { value: string; count: number }[];
  countries: { value: string; count: number }[];
  eligibilityTags: string[];
  total: number;
  refreshedAt: string | null;
  ingestErrors: { source: string; message: string }[];
};

export type JobQuery = {
  q?: string;
  location?: string;
  remote?: string;
  workMode?: string;
  country?: string;
  eligibility?: string;
  eligibleFrom?: string;
  postedWithin?: string;
  category?: string;
  type?: string;
  source?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

export type JobListResponse = {
  jobs: Job[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasMore: boolean;
};

export type Overview = {
  totals: { users: number; activeJobs: number; applications: number; savedJobs: number };
  statuses: Record<string, number>;
  recentApplications: Application[];
  recentUsers: {
    id: string;
    name: string;
    email: string;
    role: string;
    headline: string;
    createdAt: string;
  }[];
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  headline: string;
  location: string;
  applicationCount: number;
  createdAt: string;
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      ...init,
    });
  } catch {
    throw new ApiError("We could not reach the server. Check your connection and try again.", 0);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      (data as { error?: string } | null)?.error || `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status);
  }

  return data as T;
}

const post = <T,>(path: string, body?: unknown, method = "POST") =>
  request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const getStats = () => request<Stats>("/stats");

export function getJobs(query: JobQuery = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const suffix = params.toString();
  return request<JobListResponse>(`/jobs${suffix ? `?${suffix}` : ""}`);
}

export const getJobFilters = () => request<JobFilters>("/jobs/filters");

export const getJob = (id: string) =>
  request<{ job: Job; application: Application | null; saved: boolean }>(
    `/jobs/${encodeURIComponent(id)}`
  );

export const register = (input: {
  name: string;
  email: string;
  password: string;
  headline?: string;
  adminInvite?: string;
}) => post<{ user: User; firstAdmin: boolean }>("/auth/register", input);

export const login = (input: { email: string; password: string }) =>
  post<{ user: User }>("/auth/login", input);

export const logout = () => post<{ ok: boolean }>("/auth/logout");

export const getMe = () => request<{ user: User | null }>("/auth/me");

export const updateProfile = (input: Partial<User>) =>
  post<{ user: User }>("/profile", input, "PATCH");

export const changePassword = (input: { currentPassword: string; newPassword: string }) =>
  post<{ ok: boolean }>("/auth/password", input);

export const applyToJob = (
  id: string,
  input: {
    coverLetter: string;
    resumeUrl?: string;
    useBuiltCv?: boolean;
    expectedSalary?: string;
    availability?: string;
  }
) => post<{ application: Application }>(`/jobs/${encodeURIComponent(id)}/apply`, input);

export const getApplications = () =>
  request<{
    applications: Application[];
    counts: { total: number; active: number; interview: number; offers: number };
  }>("/applications");

export const withdrawApplication = (id: string) =>
  post<{ ok: boolean }>(`/applications/${encodeURIComponent(id)}/withdraw`);

export const getSaved = () => request<{ jobs: Job[] }>("/saved");

export const saveJob = (id: string) =>
  post<{ saved: boolean }>(`/jobs/${encodeURIComponent(id)}/save`);

export const unsaveJob = (id: string) =>
  request<{ saved: boolean }>(`/jobs/${encodeURIComponent(id)}/save`, { method: "DELETE" });

export const getRecommendedJobs = () =>
  request<{ jobs: RecommendedJob[]; profileReady: boolean }>("/jobs/recommended");

export const getAlerts = () => request<{ alerts: SavedAlert[] }>("/alerts");

export const createAlert = (input: { name: string; query: Partial<JobQuery> }) =>
  post<{ alert: SavedAlert }>("/alerts", input);

export const ackAlert = (id: string) =>
  post<{ ok: boolean; lastCheckedAt: string }>(`/alerts/${encodeURIComponent(id)}/ack`);

export const deleteAlert = (id: string) =>
  request<{ ok: boolean }>(`/alerts/${encodeURIComponent(id)}`, { method: "DELETE" });

export const reportJob = (id: string, input: { reason: string; details?: string }) =>
  post<{ ok: boolean; reportId: string }>(`/jobs/${encodeURIComponent(id)}/report`, input);

export const exportAccount = () => request<Record<string, unknown>>("/account/export");

export const deleteAccount = (password: string) =>
  request<{ ok: boolean }>("/account", {
    method: "DELETE",
    body: JSON.stringify({ password }),
  });

export type JobReport = {
  id: string;
  jobId: string;
  reason: string;
  details: string;
  status: string;
  moderatorNote: string;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
  job?: { id: string; title: string; company: string; source: string; isActive: boolean };
};

export type AuditLogEntry = {
  id: string;
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export const getAdminReports = (status = "") =>
  request<{ reports: JobReport[] }>(`/admin/reports${status ? `?status=${encodeURIComponent(status)}` : ""}`);

export const updateAdminReport = (
  id: string,
  input: { status: string; moderatorNote?: string; closeJob?: boolean }
) => post<{ ok: boolean; status: string; closedJob: boolean }>(`/admin/reports/${encodeURIComponent(id)}`, input, "PATCH");

export type AuditCursor = { before: string; beforeId: string };
export type AdminAuditPage = { logs: AuditLogEntry[]; nextCursor: AuditCursor | null; retentionDays: number };

export const getAdminAuditLogs = (cursor?: AuditCursor) => {
  const params = new URLSearchParams({ pageSize: "100" });
  if (cursor) {
    params.set("before", cursor.before);
    params.set("beforeId", cursor.beforeId);
  }
  return request<AdminAuditPage>(`/admin/audit?${params.toString()}`);
};

export const getAdminOverview = () => request<Overview>("/admin/overview");

export const getAdminJobs = (query: { q?: string; page?: number } = {}) => {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.page) params.set("page", String(query.page));
  params.set("pageSize", "20");
  return request<{ jobs: Job[]; total: number; page: number; pageSize: number }>(
    `/admin/jobs?${params.toString()}`
  );
};

export const createAdminJob = (input: {
  title: string;
  company: string;
  description: string;
  category?: string;
  location?: string;
  country?: string;
  workMode?: WorkMode;
  employmentType?: string;
  salary?: string;
  remote?: boolean;
  applyUrl?: string;
  refugeeTags?: string[];
}) => post<{ job: Job }>("/admin/jobs", input);

export const updateAdminJob = (
  id: string,
  input: Partial<Pick<Job, "title" | "company" | "location" | "country" | "workMode" | "category" | "salary" | "description" | "refugeeTags">> & {
    employmentType?: string;
    applyUrl?: string;
    remote?: boolean;
    isActive?: boolean;
  }
) => post<{ job: Job }>(`/admin/jobs/${encodeURIComponent(id)}`, input, "PATCH");

export const refreshJobs = () =>
  post<{ summary: { fetched: number; sources: { label: string; count: number }[]; errors: { label: string; message: string }[] } }>(
    "/admin/refresh"
  );

export const getAdminApplications = (query: { status?: string; page?: number } = {}) => {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.page) params.set("page", String(query.page));
  params.set("pageSize", "20");
  return request<{ applications: Application[]; total: number; page: number; pageSize: number }>(
    `/admin/applications?${params.toString()}`
  );
};

export const updateAdminApplication = (id: string, input: { status?: string; note?: string }) =>
  post<{ application: Application }>(
    `/admin/applications/${encodeURIComponent(id)}`,
    input,
    "PATCH"
  );

export const getAdminUsers = () => request<{ users: AdminUser[] }>("/admin/users");

export const updateAdminUser = (id: string, input: { role?: "candidate" | "admin"; isActive?: boolean }) =>
  post<{ ok: boolean; role: string; isActive: boolean }>(`/admin/users/${encodeURIComponent(id)}`, input, "PATCH");

export const deleteAdminUser = (id: string) =>
  request<{ ok: boolean }>(`/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });

export function useApi<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    loader()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, setData };
}
