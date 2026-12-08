import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Loader2,
  MapPin,
  Send,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { applyToJob, getJob, reportJob, saveJob, unsaveJob, type Application, type Job } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Badge, Button, Card, Field, Input, Select, StatusPill, Textarea } from "@/components/ui";
import { initials, initialsColor, timeAgo } from "@/lib/format";

const SOURCE_LABEL: Record<string, string> = {
  remotive: "Remotive",
  jobicy: "Jobicy",
  arbeitnow: "Arbeitnow",
  remoteok: "RemoteOK",
  himalayas: "Himalayas",
  weworkremotely: "WeWorkRemotely",
  workingnomads: "Working Nomads",
  reliefweb: "ReliefWeb",
  mifotra: "MIFOTRA",
  mucuruzi: "Mucuruzi (Rwanda)",
  jobinrwanda: "JobInRwanda",
  ngojobsafrica: "NGO Jobs Africa",
  devnetjobs: "DevNet International",
  idealist: "Idealist",
  internal: "TalentHub",
  greenhouse: "Employer careers page",
  lever: "Employer careers page",
  ashby: "Employer careers page",
};

export default function JobDetail() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [job, setJob] = useState<Job | null>(null);
  const [application, setApplication] = useState<Application | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [coverLetter, setCoverLetter] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");
  const [useBuiltCv, setUseBuiltCv] = useState(false);
  const [expectedSalary, setExpectedSalary] = useState("");
  const [availability, setAvailability] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("expired");
  const [reportDetails, setReportDetails] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getJob(id)
      .then((data) => {
        if (cancelled) return;
        setJob(data.job);
        setApplication(data.application);
        setSaved(data.saved);
        setResumeUrl(user?.resumeUrl || "");
        setUseBuiltCv(Boolean(user?.hasBuiltCv && !user?.resumeUrl));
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
  }, [id, user?.id]);

  async function toggleSave() {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/jobs/${id}`)}`);
      return;
    }
    try {
      if (saved) {
        await unsaveJob(id);
        setSaved(false);
        toast.success("Removed from saved jobs.");
      } else {
        await saveJob(id);
        setSaved(true);
        toast.success("Job saved. Find it under Saved.");
      }
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function submitReport(event: FormEvent) {
    event.preventDefault();
    if (!job) return;
    setReporting(true);
    try {
      await reportJob(job.id, { reason: reportReason, details: reportDetails });
      setReported(true);
      setReportOpen(false);
      setReportDetails("");
      toast.success("Thank you. Your report has been sent to our review team.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setReporting(false);
    }
  }

  async function submitApplication(event: FormEvent) {
    event.preventDefault();
    if (!job) return;
    setSubmitting(true);
    try {
      const result = await applyToJob(job.id, {
        coverLetter,
        resumeUrl: useBuiltCv ? undefined : resumeUrl,
        useBuiltCv,
        expectedSalary,
        availability,
      });
      setApplication(result.application);
      toast.success("Application sent. Track its status in your dashboard.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          This role is not available
        </h1>
        <p className="mt-2 text-sm text-slate-600">{error || "The posting may have been closed."}</p>
        <Button className="mt-6" onClick={() => navigate("/jobs")}>
          Browse open jobs
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
      <Link
        to="/jobs"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" /> All jobs
      </Link>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="p-6 sm:p-8">
            <div className="flex items-start gap-4">
              {job.companyLogo ? (
                <img
                  src={job.companyLogo}
                  alt=""
                  className="h-14 w-14 rounded-2xl border border-slate-100 bg-white object-contain p-1.5"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <span
                  className={`grid h-14 w-14 place-items-center rounded-2xl text-lg font-bold ${initialsColor(job.company)}`}
                >
                  {initials(job.company)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5" /> {job.company}
                  </span>
                  <span>·</span>
                  <span>{job.postedAt ? timeAgo(job.postedAt) : "Posting date not provided"}</span>
                  <span>·</span>
                  <span>via {job.sourceName || SOURCE_LABEL[job.source] || job.source}</span>
                  {job.expiresAt ? (
                    <span className="font-semibold text-peach-700">
                      Deadline: {new Date(job.expiresAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      No deadline stated by source
                    </span>
                  )}
                </div>
                <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl">
                  {job.title}
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4" /> {job.location || job.country || "Location not specified"}
                  </span>
                  <Badge tone={job.workMode === "remote" ? "brand" : job.workMode === "hybrid" ? "peach" : "slate"} className="capitalize">
                    {job.workMode === "remote" && <Wifi className="mr-1 h-3 w-3" />}
                    {job.workMode === "onsite" ? "On-site" : job.workMode}
                  </Badge>
                  {job.employmentType && <Badge tone="slate">{job.employmentType}</Badge>}
                  <Badge tone="brand">{job.category}</Badge>
                </div>
                {job.refugeeTags && job.refugeeTags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {job.refugeeTags.map((tag) => (
                      <Badge key={tag} tone="peach">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {job.salary && (
              <div className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                Compensation: {job.salary}
              </div>
            )}

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <p className="font-semibold text-slate-800">Location and eligibility</p>
              {job.eligibleCountries.length > 0 ? (
                <p className="mt-1">The source explicitly lists these candidate countries: {job.eligibleCountries.join(", ")}.</p>
              ) : job.workMode === "remote" ? (
                <p className="mt-1">The source does not list which countries remote applicants may work from. Check the original listing before applying.</p>
              ) : (
                <p className="mt-1">Check the original listing for work authorization and location requirements.</p>
              )}
              {job.eligibilityNote && <p className="mt-1 text-slate-600">Source location note: {job.eligibilityNote}</p>}
            </div>

            <div className="prose prose-slate mt-6 max-w-none whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {job.description || "No description was provided by the source. Open the original posting for details."}
            </div>

            {job.tags.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-5">
                {job.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="flex-1 text-xs leading-relaxed text-slate-600">
                This listing is aggregated from{" "}
                <a
                  className="font-medium text-brand-600 hover:underline"
                  href={job.applyUrl || "#"}
                  target="_blank"
                  rel="noreferrer"
                >
                  {SOURCE_LABEL[job.source] ?? job.source}
                </a>
                . {job.sourceType === "government_direct" ? "This was found on the official public-service recruitment portal." : job.sourceType === "employer_direct" ? "This was found on the employer's public careers feed." : "This was found through a job-listing feed."} The last check means the listing appeared in that source; it does not confirm hiring eligibility or guarantee that the employer has not since closed it. Confirm the details on the original page. Never pay application or recruitment fees.
              </p>
              {!reported ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setReportOpen((v) => !v)}
                  className="shrink-0 text-slate-600"
                >
                  <Flag className="h-3.5 w-3.5" /> Report listing
                </Button>
              ) : (
                <Badge tone="amber">Reported for review</Badge>
              )}
            </div>

            {reportOpen && (
              <form onSubmit={submitReport} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Reason">
                    <Select value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                      <option value="expired">Listing expired or closed</option>
                      <option value="scam_or_fee">Suspicious / asks for money or fees</option>
                      <option value="broken_link">Broken or wrong application link</option>
                      <option value="misleading_location">Misleading location or remote claim</option>
                      <option value="duplicate">Duplicate posting</option>
                      <option value="other">Other concern</option>
                    </Select>
                  </Field>
                  <Field label="Details (optional)">
                    <Input
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Briefly describe what needs attention"
                      maxLength={500}
                    />
                  </Field>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setReportOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="secondary" size="sm" loading={reporting}>
                    Submit report
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-5">
            {job.source !== "internal" && job.applyUrl ? (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Open original listing
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    Follow the original source link to review current requirements and apply through the employer&apos;s stated process.
                  </p>
                </div>

                <Button
                  variant="peach"
                  className="w-full font-bold"
                  onClick={() => window.open(job.applyUrl as string, "_blank", "noopener,noreferrer")}
                >
                  <ExternalLink className="h-4 w-4" /> Continue to listing
                </Button>

                <p className="text-xs leading-relaxed text-slate-500">
                  Need a clean CV before you apply?{" "}
                  <Link
                    to={user ? "/profile" : `/register?next=${encodeURIComponent("/profile")}`}
                    className="font-semibold text-brand-700 underline"
                  >
                    Build and download your PDF CV
                  </Link>{" "}
                  for free.
                </p>

                <Button variant="secondary" className="w-full" onClick={toggleSave}>
                  {saved ? (
                    <>
                      <BookmarkCheck className="h-4 w-4 text-brand-600" /> Saved to your list
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" /> Save job for later
                    </>
                  )}
                </Button>
              </div>
            ) : application ? (
              <div className="text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <h2 className="mt-3 font-display text-lg font-semibold text-slate-900">
                  Application submitted
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Submitted {timeAgo(application.createdAt)}
                </p>
                <div className="mt-3 flex justify-center">
                  <StatusPill status={application.status} />
                </div>
                <Button
                  variant="secondary"
                  className="mt-5 w-full"
                  onClick={() => navigate("/dashboard")}
                >
                  Track my application
                </Button>
              </div>
            ) : !user ? (
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Apply in minutes
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Create a free account to apply, save roles, and track every response in one
                  dashboard.
                </p>
                <div className="mt-4 space-y-2">
                  <Button
                    className="w-full"
                    onClick={() =>
                      navigate(`/register?next=${encodeURIComponent(`/jobs/${id}`)}`)
                    }
                  >
                    Create account to apply
                  </Button>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => navigate(`/login?next=${encodeURIComponent(`/jobs/${id}`)}`)}
                  >
                    I already have an account
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitApplication} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Apply for this role
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Your application is stored here and visible to the TalentHub team.
                  </p>
                </div>

                <Field
                  label="Cover letter"
                  hint="Tell them why you are a strong fit. Minimum 30 characters."
                  required
                >
                  <Textarea
                    rows={7}
                    required
                    minLength={30}
                    maxLength={4000}
                    value={coverLetter}
                    onChange={(event) => setCoverLetter(event.target.value)}
                    placeholder={`Hi ${job.company} team,\n\nI'm excited about the ${job.title} role because...`}
                  />
                </Field>

                {user.hasBuiltCv && (
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50/60 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={useBuiltCv}
                      onChange={(e) => setUseBuiltCv(e.target.checked)}
                      className="mt-0.5 rounded border-brand-300 text-brand-600 focus:ring-brand-500"
                    />
                    <span>
                      <strong className="block text-brand-900">
                        Use my TalentHub Built-In CV
                      </strong>
                      <span className="text-slate-600">
                        No external PDF link needed — attaches your profile CV automatically.
                      </span>
                    </span>
                  </label>
                )}

                {!useBuiltCv && (
                  <Field
                    label="Resume link"
                    hint={
                      user.hasBuiltCv
                        ? "Or check the box above to use your Built-In CV."
                        : "Paste a resume URL, or build a free CV in your Profile."
                    }
                  >
                    <Input
                      type="url"
                      value={resumeUrl}
                      onChange={(event) => setResumeUrl(event.target.value)}
                      placeholder="https://drive.google.com/..."
                    />
                  </Field>
                )}

                {!user.hasBuiltCv && !resumeUrl && (
                  <p className="text-xs text-slate-600">
                    No resume link handy?{" "}
                    <Link to="/profile" className="font-semibold text-brand-700 underline">
                      Build your free CV in 2 minutes
                    </Link>
                    .
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Expected salary">
                    <Input
                      value={expectedSalary}
                      onChange={(event) => setExpectedSalary(event.target.value)}
                      placeholder="USD 1,500/mo"
                    />
                  </Field>
                  <Field label="Availability">
                    <Input
                      value={availability}
                      onChange={(event) => setAvailability(event.target.value)}
                      placeholder="Immediately"
                    />
                  </Field>
                </div>

                <Button type="submit" className="w-full" loading={submitting}>
                  <Send className="h-4 w-4" /> Submit application
                </Button>
                <p className="text-center text-[11px] leading-relaxed text-slate-500">
                  Your cover letter and selected CV/resume link are stored with your application for the TalentHub review team. You can withdraw before an offer is made.
                </p>
              </form>
            )}

            {!application && (job.source === "internal" || !job.applyUrl) && (
              <div className="mt-4 flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={toggleSave}>
                  {saved ? (
                    <>
                      <BookmarkCheck className="h-4 w-4 text-brand-600" /> Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" /> Save
                    </>
                  )}
                </Button>
                {job.applyUrl && (
                  <Button
                    variant="dark"
                    className="flex-1"
                    onClick={() => window.open(job.applyUrl as string, "_blank", "noopener")}
                  >
                    <ExternalLink className="h-4 w-4" /> Original
                  </Button>
                )}
              </div>
            )}
          </Card>

          <Card className="p-5 text-sm">
            <h3 className="flex items-center gap-2 font-display font-semibold text-slate-900">
              <Clock className="h-4 w-4 text-brand-600" /> Keep it moving
            </h3>
            <ul className="mt-3 space-y-2 text-slate-600">
              <li>• Tailor your cover letter to the role.</li>
              <li>• Make sure your resume link is viewable by anyone with the link.</li>
              <li>• Check your dashboard for status updates.</li>
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}
