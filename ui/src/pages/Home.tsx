import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  Check,
  Globe,
  Laptop,
  MapPin,
  Search,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { getJobs, getStats, type Job, type Stats } from "@/lib/api";
import JobCard from "@/components/JobCard";
import { Badge, Button, Input, Skeleton } from "@/components/ui";
import { timeAgo, truncate } from "@/lib/format";

export default function Home() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(null);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [q, setQ] = useState("");
  const [location, setLocation] = useState("");

  useEffect(() => {
    getStats().then(setStats).catch(() => setStats(null));
    getJobs({ pageSize: 6, sort: "newest" })
      .then((result) => setJobs(result.jobs))
      .catch(() => setJobs([]));
  }, []);

  function search(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (location.trim()) params.set("location", location.trim());
    navigate(`/jobs${params.toString() ? `?${params.toString()}` : ""}`);
  }

  return (
    <div>
      {/* Hero section modeled after the Deep Teal & Warm Peach palette */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-brand-600 text-white">
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-peach-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand-500/25 blur-3xl" />

        <div className="mx-auto grid w-full max-w-[1440px] items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-10 lg:py-20">
          <div className="lg:col-span-6">
            <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
              Real Work for
              <br />
              Every Talent
              <span className="text-peach-400">.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
              TalentHub helps refugees and skilled job seekers in Rwanda and worldwide discover
              current remote, hybrid, and on-site listings, with source and location details to check.
            </p>

            <ul className="mt-6 space-y-2.5 text-sm text-white/90 sm:text-base">
              {[
                "Listings checked against their sources and hidden when stale",
                "Filter by Remote, Hybrid, On-site, Country, or Rwanda priority",
                "Spot roles with no location barrier, entry-level, or NGO pathways",
                "Apply in minutes and track every stage in one workspace",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-peach-400" strokeWidth={2.5} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <form
              onSubmit={search}
              className="mt-8 flex flex-col gap-2 rounded-2xl bg-white/10 p-2 ring-1 ring-white/20 backdrop-blur sm:flex-row"
            >
              <div className="flex flex-1 items-center gap-2 rounded-xl bg-white px-3.5">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <Input
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                  placeholder="Job title, skill, or company"
                  className="h-11 border-0 bg-transparent px-0 text-ink shadow-none focus:ring-0"
                  aria-label="Search jobs"
                />
              </div>
              <div className="flex flex-1 items-center gap-2 rounded-xl bg-white px-3.5">
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                <Input
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="Rwanda, Kigali, or Worldwide"
                  className="h-11 border-0 bg-transparent px-0 text-ink shadow-none focus:ring-0"
                  aria-label="Location"
                />
              </div>
              <Button
                type="submit"
                variant="peach"
                size="lg"
                className="h-11 shrink-0 rounded-xl px-6 font-bold"
              >
                Search Jobs
              </Button>
            </form>

            <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-2 text-xs text-white/80 sm:text-sm">
              <span className="inline-flex items-center gap-2">
                <BriefcaseBusiness className="h-4 w-4 text-peach-400" />
                <strong className="font-semibold text-white">{stats?.activeJobs ?? "—"}</strong> open roles
              </span>
              <span className="inline-flex items-center gap-2">
                <Building2 className="h-4 w-4 text-peach-400" />
                <strong className="font-semibold text-white">{stats?.companies ?? "—"}</strong> employers
              </span>
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4 text-peach-400" />
                <strong className="font-semibold text-white">{stats?.candidates ?? 0}</strong> members
              </span>
              <span className="inline-flex items-center gap-2">
                <Send className="h-4 w-4 text-peach-400" />
                <strong className="font-semibold text-white">{stats?.applications ?? 0}</strong> applications
              </span>
            </div>
          </div>

          {/* Right-side clean UI preview card mirroring the screenshot */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-white/15 bg-white p-4 text-ink shadow-2xl shadow-brand-900/40 sm:p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-brand-600" />
                  <span className="font-display text-sm font-bold text-ink">
                    Live Opportunity Feed
                  </span>
                </div>
                <span className="rounded-full bg-peach-50 px-2.5 py-1 text-[11px] font-semibold text-peach-700">
                  Real-time sync
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {jobs === null ? (
                  Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-16 w-full rounded-xl" />
                  ))
                ) : jobs.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Syncing live feeds...
                  </p>
                ) : (
                  jobs.slice(0, 4).map((job) => (
                    <Link
                      key={job.id}
                      to={`/jobs/${encodeURIComponent(job.id)}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F8FAFB] px-3.5 py-3 transition hover:border-brand-200 hover:bg-brand-50/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-semibold text-ink">
                          {truncate(job.title, 44)}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {job.company} · {truncate(job.location || job.country || "Location not specified", 24)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge
                          tone={
                            job.workMode === "remote"
                              ? "brand"
                              : job.workMode === "hybrid"
                                ? "peach"
                                : "slate"
                          }
                          className="px-2 py-0.5 text-[11px] font-semibold capitalize"
                        >
                          {job.workMode}
                        </Badge>
                        <span className="text-[11px] text-slate-400">
                          {timeAgo(job.postedAt)}
                        </span>
                      </div>
                    </Link>
                  ))
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-500">
                  Remote · Hybrid · On-site · Rwanda &amp; Global
                </span>
                <Link
                  to="/jobs"
                  className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700"
                >
                  Explore all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick pathways */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-12 sm:px-6 lg:px-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Rwanda & East Africa",
              desc: "Local, NGO, and regional opportunities prioritized for candidates in Rwanda.",
              to: "/jobs?country=Rwanda&sort=rwanda",
              icon: MapPin,
            },
            {
              title: "Remote Worldwide",
              desc: "Work from anywhere with no location or relocation barriers.",
              to: "/jobs?workMode=remote",
              icon: Globe,
            },
            {
              title: "Hybrid Roles",
              desc: "Flexible split between office collaboration and remote work.",
              to: "/jobs?workMode=hybrid",
              icon: Laptop,
            },
            {
              title: "On-Site Opportunities",
              desc: "In-person roles across operations, engineering, support, and field teams.",
              to: "/jobs?workMode=onsite",
              icon: Building2,
            },
          ].map((card) => (
            <Link
              key={card.title}
              to={card.to}
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-600 group-hover:text-white">
                <card.icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold text-ink">{card.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{card.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Latest live roles */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-14 sm:px-6 lg:px-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Updated continuously
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">
              Latest source-checked openings
            </h2>
          </div>
          <Link
            to="/jobs"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700"
          >
            View all jobs <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {jobs === null
            ? Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-64 w-full rounded-2xl" />
              ))
            : jobs.map((job) => <JobCard key={job.id} job={job} />)}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-16 sm:px-6 lg:px-10">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 shadow-soft sm:p-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-peach-600">
              Built for clarity and access
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">
              From discovery to offer, without guesswork
            </h2>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Build your profile once",
                body: "Add your skills, languages, location, and resume link so you are ready to apply immediately.",
              },
              {
                step: "02",
                title: "Filter by real eligibility",
                body: "Narrow down by Remote, Hybrid, On-site, Rwanda priority, or entry-level and NGO roles.",
              },
              {
                step: "03",
                title: "Track every application",
                body: "Monitor status updates from submission through interview and offer in your dashboard.",
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl bg-[#F5F7F8] p-6">
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-600">
                  <ShieldCheck className="h-4 w-4 text-peach-500" />
                  Step {item.step}
                </span>
                <h3 className="mt-3 font-display text-lg font-bold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
