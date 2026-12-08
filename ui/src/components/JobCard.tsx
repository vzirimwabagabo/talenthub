import { Link } from "react-router-dom";
import { Bookmark, BookmarkCheck, Building2, Globe, Laptop, MapPin } from "lucide-react";
import type { Job, WorkMode } from "@/lib/api";
import { Badge } from "@/components/ui";
import { initials, initialsColor, timeAgo, truncate } from "@/lib/format";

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
};

const WORK_MODE_META: Record<WorkMode, { label: string; tone: "brand" | "peach" | "slate" }> = {
  remote: { label: "Remote", tone: "brand" },
  hybrid: { label: "Hybrid", tone: "peach" },
  onsite: { label: "On-site", tone: "slate" },
};

export default function JobCard({
  job,
  saved,
  onToggleSave,
  compact = false,
}: {
  job: Job;
  saved?: boolean;
  onToggleSave?: (job: Job) => void;
  compact?: boolean;
}) {
  const mode = WORK_MODE_META[job.workMode] ?? (job.remote ? WORK_MODE_META.remote : WORK_MODE_META.onsite);
  const ModeIcon = job.workMode === "remote" ? Globe : job.workMode === "hybrid" ? Laptop : Building2;

  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lg hover:shadow-brand-900/5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {job.companyLogo ? (
            <img
              src={job.companyLogo}
              alt=""
              loading="lazy"
              className="h-11 w-11 shrink-0 rounded-xl border border-slate-100 bg-white object-contain p-1"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          ) : (
            <span
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-bold ${initialsColor(job.company)}`}
            >
              {initials(job.company)}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-medium uppercase tracking-wide text-slate-400">
              {job.company}
            </p>
            <h3 className="mt-0.5 font-display text-base font-semibold leading-snug text-ink">
              <Link to={`/jobs/${encodeURIComponent(job.id)}`} className="hover:text-brand-600">
                <span className="absolute inset-0" aria-hidden="true" />
                {truncate(job.title, 70)}
              </Link>
            </h3>
          </div>
        </div>

        {onToggleSave && (
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onToggleSave(job);
            }}
            className="relative z-10 -mr-1 -mt-1 rounded-lg p-2 text-slate-400 transition hover:bg-brand-50 hover:text-brand-600"
            aria-label={saved ? "Remove from saved jobs" : "Save job"}
          >
            {saved ? (
              <BookmarkCheck className="h-5 w-5 text-brand-600" />
            ) : (
              <Bookmark className="h-5 w-5" />
            )}
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Badge tone={mode.tone} className="gap-1 py-0.5 font-semibold">
          <ModeIcon className="h-3 w-3" /> {mode.label}
        </Badge>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-slate-400" />
          {truncate(job.location || job.country || "Location not specified", 28)}
        </span>
        {job.employmentType && <span className="capitalize text-slate-500">{job.employmentType}</span>}
      </div>

      {!compact && job.salary && (
        <p className="mt-3 text-sm font-semibold text-brand-700">{job.salary}</p>
      )}

      {!compact && (
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-500">
          {truncate(job.description.replace(/\s+/g, " "), 155)}
        </p>
      )}

      {(job.refugeeTags?.length > 0 || job.tags.length > 0) && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {job.refugeeTags?.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-peach-50 px-2 py-1 text-[11px] font-medium text-peach-700"
            >
              {tag}
            </span>
          ))}
          {job.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-600">
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-400">
        <span>
          {job.postedAt ? timeAgo(job.postedAt) : "Posting date not provided"}
          {job.expiresAt ? (
            <span className="ml-1.5 font-medium text-peach-700">
              · Closes {new Date(job.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </span>
          ) : (
            <span className="ml-1.5 text-slate-400">· No deadline stated</span>
          )}
        </span>
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            {job.sourceName || SOURCE_LABEL[job.source] || job.source}
          </span>
          {job.sourceVerifiedAt && (
            <span className="text-[11px] text-slate-400" title={`Last seen in source ${new Date(job.sourceVerifiedAt).toLocaleString()}`}>
              Checked {timeAgo(job.sourceVerifiedAt)}
            </span>
          )}
          <span className="text-xs font-semibold text-brand-600">View role →</span>
        </div>
      </div>
    </article>
  );
}
