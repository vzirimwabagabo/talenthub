import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  CalendarCheck,
  FileText,
  Languages,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  ackAlert,
  deleteAlert,
  getAlerts,
  getApplications,
  getRecommendedJobs,
  getSaved,
  withdrawApplication,
  type Application,
  type RecommendedJob,
  type SavedAlert,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Badge, Button, Card, EmptyState, Skeleton, StatusPill } from "@/components/ui";
import { formatDate, timeAgo } from "@/lib/format";

function buildAlertUrl(alert: SavedAlert) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(alert.query || {})) {
    if (v) params.set(k, String(v));
  }
  return `/jobs?${params.toString()}`;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [alerts, setAlerts] = useState<SavedAlert[] | null>(null);
  const [recommended, setRecommended] = useState<RecommendedJob[] | null>(null);
  const [profileReady, setProfileReady] = useState(true);
  const [counts, setCounts] = useState({ total: 0, active: 0, interview: 0, offers: 0 });
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    getApplications()
      .then((result) => {
        setApplications(result.applications);
        setCounts(result.counts);
      })
      .catch((err: Error) => {
        setApplications([]);
        toast.error(err.message);
      });
    getSaved()
      .then((result) => setSavedCount(result.jobs.length))
      .catch(() => setSavedCount(0));
    getAlerts()
      .then((result) => setAlerts(result.alerts))
      .catch(() => setAlerts([]));
    getRecommendedJobs()
      .then((result) => {
        setRecommended(result.jobs);
        setProfileReady(result.profileReady);
      })
      .catch(() => setRecommended([]));
  }, []);

  async function withdraw(application: Application) {
    if (!window.confirm(`Withdraw your application for ${application.job?.title}?`)) return;
    setBusyId(application.id);
    try {
      await withdrawApplication(application.id);
      setApplications((current) =>
        (current ?? []).map((item) =>
          item.id === application.id ? { ...item, status: "withdrawn" } : item
        )
      );
      toast.success("Application withdrawn.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function removeAlert(alert: SavedAlert) {
    try {
      await deleteAlert(alert.id);
      setAlerts((prev) => (prev ?? []).filter((a) => a.id !== alert.id));
      toast.success("Job alert removed.");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const completeness = user
    ? Math.round(
        ([
          user.headline,
          user.bio,
          user.location,
          user.skills,
          user.languages,
          user.hasBuiltCv || user.resumeUrl,
        ].filter((value) => (typeof value === "boolean" ? value : Boolean(value && value.trim())))
          .length /
          6) *
          100
      )
    : 0;

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Your dashboard
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-slate-900">
            Welcome back, {user?.name.split(" ")[0] ?? "Candidate"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Track applications, manage saved job alerts, and discover roles matched to your languages and skills.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => (window.location.href = "/profile")}>
            Edit profile &amp; CV
          </Button>
          <Button variant="peach" onClick={() => (window.location.href = "/jobs")}>
            Find jobs
          </Button>
        </div>
      </div>

      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Applications", value: counts.total, icon: Send, tone: "text-brand-600 bg-brand-50" },
          { label: "In progress", value: counts.active, icon: BriefcaseBusiness, tone: "text-sky-600 bg-sky-50" },
          { label: "Interviews / offers", value: counts.interview, icon: CalendarCheck, tone: "text-emerald-600 bg-emerald-50" },
          { label: "Saved jobs", value: savedCount ?? 0, icon: Bookmark, tone: "text-amber-600 bg-amber-50" },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-500">{stat.label}</span>
              <span className={`grid h-9 w-9 place-items-center rounded-xl ${stat.tone}`}>
                <stat.icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-slate-900">{stat.value}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-slate-900">
                <Languages className="h-5 w-5 text-brand-600" /> Matched to your languages &amp; skills
              </h2>
              <Link to="/profile" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                Update skills &amp; languages
              </Link>
            </div>

            {recommended === null ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 2 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : !profileReady || recommended.length === 0 ? (
              <div className="p-5 text-sm text-slate-600">
                <p>
                  Add your spoken languages (English, French, Kinyarwanda, Swahili, Arabic) and key skills in your{" "}
                  <Link to="/profile" className="font-semibold text-brand-700 underline">
                    profile
                  </Link>{" "}
                  to see tailored Rwanda and remote opportunities here automatically.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recommended.slice(0, 6).map((job) => (
                  <li key={job.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <Link
                        to={`/jobs/${encodeURIComponent(job.id)}`}
                        className="font-semibold text-slate-900 hover:text-brand-700"
                      >
                        {job.title}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {job.company} · {job.location}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {job.matchReasons.map((reason) => (
                          <Badge key={reason} tone="peach">
                            {reason}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <Link
                      to={`/jobs/${encodeURIComponent(job.id)}`}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                    >
                      View role <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="font-display text-lg font-semibold text-slate-900">My applications</h2>
              <Link to="/jobs" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                Browse jobs
              </Link>
            </div>

            {applications === null ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-20" />
                ))}
              </div>
            ) : applications.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<FileText className="h-6 w-6" />}
                  title="No applications yet"
                  description="Find a role that fits, send a tailored application and it will show up here with its status."
                  action={<Button onClick={() => (window.location.href = "/jobs")}>Browse open jobs</Button>}
                />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {applications.map((application) => (
                  <li key={application.id} className="px-5 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <Link
                          to={`/jobs/${encodeURIComponent(application.jobId)}`}
                          className="font-medium text-slate-900 hover:text-brand-700"
                        >
                          {application.job?.title ?? "Role"}
                        </Link>
                        <p className="text-sm text-slate-500">
                          {application.job?.company}
                          {application.job?.location ? ` · ${application.job.location}` : ""}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Applied {timeAgo(application.createdAt)} · {formatDate(application.createdAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill status={application.status} />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => (window.location.href = `/jobs/${encodeURIComponent(application.jobId)}`)}
                        >
                          View <ArrowUpRight className="h-3.5 w-3.5" />
                        </Button>
                        {!["withdrawn", "offer", "rejected"].includes(application.status) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            loading={busyId === application.id}
                            onClick={() => withdraw(application)}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Withdraw
                          </Button>
                        )}
                      </div>
                    </div>
                    {application.adminNote && (
                      <div className="mt-3 rounded-xl bg-brand-50/60 px-3.5 py-2.5 text-sm text-brand-900">
                        <span className="font-semibold">Note from the team: </span>
                        {application.adminNote}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-900">
                <Bell className="h-4 w-4 text-brand-600" /> Saved Job Alerts
              </h2>
              <Link to="/jobs" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                + New alert
              </Link>
            </div>
            {alerts === null ? (
              <Skeleton className="mt-3 h-20" />
            ) : alerts.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                No saved alerts yet. Filter jobs on the Jobs page (for example, Rwanda Priority or Remote) and click &quot;Save search alert&quot;.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {alerts.map((alert) => (
                  <li
                    key={alert.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={buildAlertUrl(alert)}
                        onClick={() => ackAlert(alert.id).catch(() => undefined)}
                        className="font-semibold text-slate-900 hover:text-brand-700"
                      >
                        {alert.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeAlert(alert)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label="Delete alert"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{alert.matchCount} active roles</span>
                      {alert.newCount > 0 && (
                        <Badge tone="peach">{alert.newCount} new</Badge>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Profile &amp; CV strength
            </h2>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500 transition-all"
                style={{ width: `${completeness}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-slate-600">
              {completeness}% complete.{" "}
              {completeness < 100
                ? "Add languages, skills, or your Built-In CV so employers can evaluate you faster."
                : "Nicely done — your profile and CV are ready."}
            </p>
            <Link
              to="/profile"
              className="mt-4 inline-flex text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              {completeness < 100 ? "Complete profile & CV" : "Review profile & CV"} →
            </Link>
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-base font-semibold text-slate-900">Your snapshot</h2>
            <div className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-start gap-2 text-slate-600">
                <Badge tone="brand">Headline</Badge>
                <span className="min-w-0 flex-1 truncate">{user?.headline || "Not set yet"}</span>
              </div>
              <div className="flex items-start gap-2 text-slate-600">
                <Badge tone="slate">Languages</Badge>
                <span className="min-w-0 flex-1 truncate">{user?.languages || "Not set yet"}</span>
              </div>
              <div className="flex items-start gap-2 text-slate-600">
                <Badge tone="slate">Skills</Badge>
                <span className="min-w-0 flex-1 truncate">{user?.skills || "Not set yet"}</span>
              </div>
              <div className="flex items-start gap-2 text-slate-600">
                <Badge tone="green">CV</Badge>
                <span className="min-w-0 flex-1 truncate">
                  {user?.hasBuiltCv
                    ? "TalentHub Built-In CV"
                    : user?.resumeUrl
                      ? "External Link"
                      : "Not added yet"}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
