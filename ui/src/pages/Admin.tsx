import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  BriefcaseBusiness,
  FileText,
  FolderPlus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  createAdminJob,
  getAdminApplications,
  getAdminJobs,
  getAdminOverview,
  getAdminUsers,
  refreshJobs,
  updateAdminApplication,
  updateAdminJob,
  updateAdminUser,
  type AdminUser,
  type Application,
  type Job,
  type Overview,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Select,
  Skeleton,
  StatusPill,
  Textarea,
} from "@/components/ui";
import { formatDate, timeAgo } from "@/lib/format";

type Tab = "overview" | "jobs" | "applications" | "users";

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "overview", label: "Overview", icon: ShieldCheck },
  { id: "jobs", label: "Jobs", icon: BriefcaseBusiness },
  { id: "applications", label: "Applications", icon: FileText },
  { id: "users", label: "People", icon: Users },
];

const emptyJobForm = {
  title: "",
  company: "",
  description: "",
  category: "General",
  location: "Kigali, Rwanda",
  country: "Rwanda",
  workMode: "onsite" as "remote" | "hybrid" | "onsite",
  employmentType: "Full time",
  salary: "",
  applyUrl: "",
  remote: false,
  refugeeTags: ["Rwanda Priority"] as string[],
};

export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("overview");

  const [overview, setOverview] = useState<Overview | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [jobsTotal, setJobsTotal] = useState(0);
  const [jobSearch, setJobSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [jobForm, setJobForm] = useState(emptyJobForm);
  const [creating, setCreating] = useState(false);

  const [applications, setApplications] = useState<Application[] | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});

  const [users, setUsers] = useState<AdminUser[] | null>(null);

  function loadOverview() {
    getAdminOverview()
      .then(setOverview)
      .catch((err: Error) => toast.error(err.message));
  }

  function loadJobs(search = jobSearch) {
    getAdminJobs({ q: search })
      .then((result) => {
        setJobs(result.jobs);
        setJobsTotal(result.total);
      })
      .catch((err: Error) => {
        setJobs([]);
        toast.error(err.message);
      });
  }

  function loadApplications(status = statusFilter) {
    getAdminApplications({ status: status || undefined })
      .then((result) => setApplications(result.applications))
      .catch((err: Error) => {
        setApplications([]);
        toast.error(err.message);
      });
  }

  function loadUsers() {
    getAdminUsers()
      .then((result) => setUsers(result.users))
      .catch((err: Error) => {
        setUsers([]);
        toast.error(err.message);
      });
  }

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    if (tab === "jobs") loadJobs();
    if (tab === "applications") loadApplications();
    if (tab === "users") loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const result = await refreshJobs();
      const failed = result.summary.errors;
      toast.success(
        `Imported ${result.summary.fetched} live roles from ${result.summary.sources
          .map((source) => source.label)
          .join(", ")}.${failed.length ? ` ${failed.length} feed(s) unavailable.` : ""}`
      );
      loadOverview();
      if (tab === "jobs") loadJobs();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreateJob(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    try {
      const result = await createAdminJob({
        ...jobForm,
        applyUrl: jobForm.applyUrl.trim() || undefined,
      });
      toast.success("Job published on TalentHub.");
      setJobForm(emptyJobForm);
      setShowCreate(false);
      setJobs((current) => [result.job, ...(current ?? [])]);
      setJobsTotal((total) => total + 1);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function toggleJob(job: Job) {
    try {
      const result = await updateAdminJob(job.id, { isActive: !job.isActive });
      setJobs((current) =>
        (current ?? []).map((item) => (item.id === job.id ? result.job : item))
      );
      toast.success(result.job.isActive ? "Job reopened." : "Job closed.");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function setApplicationStatus(application: Application, status: string) {
    try {
      const result = await updateAdminApplication(application.id, { status });
      setApplications((current) =>
        (current ?? []).map((item) => (item.id === application.id ? result.application : item))
      );
      toast.success(`Marked as ${status}.`);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function saveNote(application: Application) {
    try {
      const result = await updateAdminApplication(application.id, {
        note: notes[application.id] ?? application.adminNote,
      });
      setApplications((current) =>
        (current ?? []).map((item) => (item.id === application.id ? result.application : item))
      );
      toast.success("Note saved.");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function changeRole(person: AdminUser, role: "candidate" | "admin") {
    try {
      await updateAdminUser(person.id, role);
      setUsers((current) =>
        (current ?? []).map((item) => (item.id === person.id ? { ...item, role } : item))
      );
      toast.success(`${person.name} is now ${role === "admin" ? "an administrator" : "a member"}.`);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Administrator
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-slate-900">
            TalentHub control room
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Import live jobs, publish internal roles, and move every application forward.
          </p>
        </div>
        <Button loading={refreshing} onClick={handleRefresh}>
          <RefreshCw className="h-4 w-4" /> Refresh job feeds
        </Button>
      </div>

      <div className="mt-7 flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {TABS.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === item.id
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <item.icon className="h-4 w-4" /> {item.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Active jobs", value: overview?.totals.activeJobs, icon: BriefcaseBusiness },
              { label: "Members", value: overview?.totals.users, icon: Users },
              { label: "Applications", value: overview?.totals.applications, icon: Send },
              { label: "Saved jobs", value: overview?.totals.savedJobs, icon: FileText },
            ].map((stat) => (
              <Card key={stat.label} className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-500">{stat.label}</span>
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <stat.icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 font-display text-3xl font-extrabold text-slate-900">
                  {overview ? stat.value : "—"}
                </p>
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Latest applications
                </h2>
                <button
                  onClick={() => setTab("applications")}
                  className="text-sm font-semibold text-brand-600 hover:text-brand-700"
                >
                  View all
                </button>
              </div>
              {overview === null ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-14" />
                  ))}
                </div>
              ) : overview.recentApplications.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500">
                  No applications yet. Share the jobs page with your community.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {overview.recentApplications.map((application) => (
                    <li key={application.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {application.applicant?.name}{" "}
                          <span className="font-normal text-slate-500">
                            → {application.job?.title}
                          </span>
                        </p>
                        <p className="text-xs text-slate-400">
                          {application.applicant?.email} · {timeAgo(application.createdAt)}
                        </p>
                      </div>
                      <StatusPill status={application.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Pipeline by stage
                </h2>
              </div>
              <div className="space-y-3 p-5">
                {["submitted", "reviewing", "interview", "offer", "rejected", "withdrawn"].map(
                  (status) => {
                    const value = overview?.statuses[status] ?? 0;
                    const total = Math.max(overview?.totals.applications ?? 0, 1);
                    return (
                      <div key={status}>
                        <div className="flex items-center justify-between text-sm">
                          <span className="capitalize text-slate-600">{status}</span>
                          <span className="font-medium text-slate-900">{value}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-brand-500"
                            style={{ width: `${Math.round((value / total) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Newest members</h2>
              <button
                onClick={() => setTab("users")}
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                Manage people
              </button>
            </div>
            {overview === null ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-10" />
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {overview.recentUsers.map((person) => (
                  <li key={person.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{person.name}</p>
                      <p className="truncate text-xs text-slate-400">{person.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={person.role === "admin" ? "brand" : "slate"}>{person.role}</Badge>
                      <span className="text-xs text-slate-400">{formatDate(person.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === "jobs" && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                loadJobs(jobSearch);
              }}
              className="flex w-full max-w-md items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5"
            >
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={jobSearch}
                onChange={(event) => setJobSearch(event.target.value)}
                placeholder="Search title or company"
                className="h-8 w-full bg-transparent text-sm focus:outline-none"
              />
              <Button type="submit" size="sm" variant="secondary">
                Search
              </Button>
            </form>
            <Button onClick={() => setShowCreate((open) => !open)}>
              <FolderPlus className="h-4 w-4" /> {showCreate ? "Close form" : "Post a job"}
            </Button>
          </div>

          {showCreate && (
            <Card className="p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Publish an internal job
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Internal jobs accept applications directly on TalentHub.
              </p>
              <form onSubmit={handleCreateJob} className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Job title" required>
                  <Input
                    required
                    value={jobForm.title}
                    onChange={(event) => setJobForm({ ...jobForm, title: event.target.value })}
                    placeholder="Community manager"
                  />
                </Field>
                <Field label="Company" required>
                  <Input
                    required
                    value={jobForm.company}
                    onChange={(event) => setJobForm({ ...jobForm, company: event.target.value })}
                    placeholder="TalentHub"
                  />
                </Field>
                <Field label="Location">
                  <Input
                    value={jobForm.location}
                    onChange={(event) => setJobForm({ ...jobForm, location: event.target.value })}
                    placeholder="Kigali, Rwanda or Remote"
                  />
                </Field>
                <Field label="Country">
                  <Input
                    value={jobForm.country}
                    onChange={(event) => setJobForm({ ...jobForm, country: event.target.value })}
                    placeholder="Rwanda"
                  />
                </Field>
                <Field label="Work mode">
                  <Select
                    value={jobForm.workMode}
                    onChange={(event) => {
                      const mode = event.target.value as "remote" | "hybrid" | "onsite";
                      setJobForm({ ...jobForm, workMode: mode, remote: mode === "remote" });
                    }}
                  >
                    <option value="onsite">On-site</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                  </Select>
                </Field>
                <Field label="Category">
                  <Input
                    value={jobForm.category}
                    onChange={(event) => setJobForm({ ...jobForm, category: event.target.value })}
                    placeholder="Marketing"
                  />
                </Field>
                <Field label="Employment type">
                  <Select
                    value={jobForm.employmentType}
                    onChange={(event) =>
                      setJobForm({ ...jobForm, employmentType: event.target.value })
                    }
                  >
                    <option>Full time</option>
                    <option>Part time</option>
                    <option>Contract</option>
                    <option>Internship</option>
                    <option>Freelance</option>
                  </Select>
                </Field>
                <Field label="Salary" hint="Optional. e.g. USD 800 - 1,200 / month">
                  <Input
                    value={jobForm.salary}
                    onChange={(event) => setJobForm({ ...jobForm, salary: event.target.value })}
                  />
                </Field>
                <Field label="External apply link" className="sm:col-span-2" hint="Optional. Leave blank to collect applications here.">
                  <Input
                    type="url"
                    value={jobForm.applyUrl}
                    onChange={(event) => setJobForm({ ...jobForm, applyUrl: event.target.value })}
                    placeholder="https://..."
                  />
                </Field>
                <Field label="Description" required className="sm:col-span-2">
                  <Textarea
                    rows={7}
                    required
                    minLength={30}
                    value={jobForm.description}
                    onChange={(event) =>
                      setJobForm({ ...jobForm, description: event.target.value })
                    }
                    placeholder={"About the role...\n\nResponsibilities...\n\nRequirements..."}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <span className="text-sm font-medium text-slate-700">Accessibility &amp; Pathway tags</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[
                      "Rwanda Priority",
                      "No Location Barrier",
                      "NGO & Humanitarian",
                      "Entry-Level Friendly",
                      "Support & Operations",
                      "Multilingual",
                    ].map((tag) => {
                      const active = jobForm.refugeeTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setJobForm({
                              ...jobForm,
                              refugeeTags: active
                                ? jobForm.refugeeTags.filter((t) => t !== tag)
                                : [...jobForm.refugeeTags, tag],
                            })
                          }
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "border-peach-500 bg-peach-400 text-brand-900"
                              : "border-slate-200 bg-white text-slate-600 hover:border-brand-200"
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-end sm:col-span-2">
                  <Button type="submit" variant="peach" loading={creating}>
                    Publish job
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h2 className="font-display text-base font-semibold text-slate-900">
                All jobs <span className="text-sm font-normal text-slate-400">({jobsTotal})</span>
              </h2>
              <Button variant="ghost" size="sm" onClick={() => loadJobs()}>
                Reload
              </Button>
            </div>
            {jobs === null ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-12" />
                ))}
              </div>
            ) : jobs.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<BriefcaseBusiness className="h-6 w-6" />}
                  title="No jobs found"
                  description="Refresh the feeds to pull live roles, or publish an internal job."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Role</th>
                      <th className="px-5 py-3 font-medium">Source</th>
                      <th className="px-5 py-3 font-medium">Posted</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {jobs.map((job) => (
                      <tr key={job.id}>
                        <td className="px-5 py-3">
                          <Link
                            to={`/jobs/${encodeURIComponent(job.id)}`}
                            className="font-medium text-slate-900 hover:text-brand-700"
                          >
                            {job.title}
                          </Link>
                          <p className="text-xs text-slate-400">
                            {job.company} · {job.location}
                          </p>
                        </td>
                        <td className="px-5 py-3 capitalize text-slate-600">{job.source}</td>
                        <td className="px-5 py-3 text-slate-500">{timeAgo(job.postedAt)}</td>
                        <td className="px-5 py-3">
                          <Badge tone={job.isActive ? "green" : "slate"}>
                            {job.isActive ? "Open" : "Closed"}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Button variant="ghost" size="sm" onClick={() => toggleJob(job)}>
                            {job.isActive ? "Close" : "Reopen"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "applications" && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                loadApplications(event.target.value);
              }}
              className="max-w-[220px]"
            >
              <option value="">All statuses</option>
              {["submitted", "reviewing", "interview", "offer", "rejected", "withdrawn"].map(
                (status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                )
              )}
            </Select>
            <Button variant="ghost" size="sm" onClick={() => loadApplications()}>
              Reload
            </Button>
          </div>

          {applications === null ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-24" />
              ))}
            </div>
          ) : applications.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="No applications here"
              description="Applications submitted by your community will appear in this pipeline."
            />
          ) : (
            applications.map((application) => (
              <Card key={application.id} className="p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {application.applicant?.name}
                      </h3>
                      <StatusPill status={application.status} />
                    </div>
                    <p className="text-sm text-slate-500">
                      {application.applicant?.email}
                      {application.applicant?.headline ? ` · ${application.applicant.headline}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Applied for{" "}
                      <Link
                        to={`/jobs/${encodeURIComponent(application.jobId)}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {application.job?.title}
                      </Link>{" "}
                      at {application.job?.company} · {timeAgo(application.createdAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {application.resumeUrl && (
                      <a
                        href={application.resumeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Open resume
                      </a>
                    )}
                    <Select
                      value={application.status}
                      onChange={(event) => setApplicationStatus(application, event.target.value)}
                      className="h-9 w-auto min-w-[140px] text-xs"
                    >
                      {["submitted", "reviewing", "interview", "offer", "rejected"].map(
                        (status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        )
                      )}
                    </Select>
                  </div>
                </div>

                <details className="mt-3 rounded-xl bg-slate-50 px-4 py-3">
                  <summary className="cursor-pointer text-sm font-medium text-slate-700">
                    Cover letter
                  </summary>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                    {application.coverLetter}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                    {application.expectedSalary && <span>Expected: {application.expectedSalary}</span>}
                    {application.availability && <span>Available: {application.availability}</span>}
                  </div>
                </details>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={notes[application.id] ?? application.adminNote ?? ""}
                    onChange={(event) =>
                      setNotes((current) => ({ ...current, [application.id]: event.target.value }))
                    }
                    placeholder="Internal note shown to the candidate..."
                    className="h-10 text-sm"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-10 shrink-0"
                    onClick={() => saveNote(application)}
                  >
                    Save note
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "users" && (
        <Card className="mt-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              People{" "}
              <span className="text-sm font-normal text-slate-400">({users?.length ?? 0})</span>
            </h2>
            <Button variant="ghost" size="sm" onClick={loadUsers}>
              Reload
            </Button>
          </div>
          {users === null ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-12" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Person</th>
                    <th className="px-5 py-3 font-medium">Applications</th>
                    <th className="px-5 py-3 font-medium">Joined</th>
                    <th className="px-5 py-3 font-medium text-right">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((person) => (
                    <tr key={person.id}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">
                          {person.name}
                          {person.id === user?.id && (
                            <span className="ml-2 text-xs font-normal text-slate-400">(you)</span>
                          )}
                        </p>
                        <p className="text-xs text-slate-400">{person.email}</p>
                      </td>
                      <td className="px-5 py-3 text-slate-600">{person.applicationCount}</td>
                      <td className="px-5 py-3 text-slate-500">{formatDate(person.createdAt)}</td>
                      <td className="px-5 py-3 text-right">
                        {person.id === user?.id ? (
                          <Badge tone="brand">admin</Badge>
                        ) : (
                          <Select
                            value={person.role}
                            onChange={(event) =>
                              changeRole(person, event.target.value as "candidate" | "admin")
                            }
                            className="ml-auto h-9 w-auto min-w-[130px] text-xs"
                          >
                            <option value="candidate">candidate</option>
                            <option value="admin">admin</option>
                          </Select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
