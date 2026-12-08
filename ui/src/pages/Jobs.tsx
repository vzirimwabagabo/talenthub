import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BellPlus, Filter, Search, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import {
  createAlert,
  getJobFilters,
  getJobs,
  getSaved,
  saveJob,
  unsaveJob,
  type Job,
  type JobFilters,
  type JobListResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import JobCard from "@/components/JobCard";
import { Button, EmptyState, Input, Select, Skeleton } from "@/components/ui";
import { cn } from "@/lib/format";

const WORK_MODES = [
  { value: "", label: "All modes" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

export default function Jobs() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [savingAlert, setSavingAlert] = useState(false);

  const [keyword, setKeyword] = useState(searchParams.get("q") ?? "");
  const [location, setLocation] = useState(searchParams.get("location") ?? "");
  const [filters, setFilters] = useState<JobFilters | null>(null);
  const [result, setResult] = useState<JobListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const query = useMemo(
    () => ({
      q: searchParams.get("q") ?? undefined,
      location: searchParams.get("location") ?? undefined,
      remote: searchParams.get("remote") ?? undefined,
      workMode: searchParams.get("workMode") ?? undefined,
      country: searchParams.get("country") ?? undefined,
      eligibility: searchParams.get("eligibility") ?? undefined,
      eligibleFrom: searchParams.get("eligibleFrom") ?? undefined,
      postedWithin: searchParams.get("postedWithin") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      type: searchParams.get("type") ?? undefined,
      source: searchParams.get("source") ?? undefined,
      sort: searchParams.get("sort") ?? undefined,
      page: Number(searchParams.get("page") ?? 1) || 1,
      pageSize: 12,
    }),
    [searchParams]
  );

  useEffect(() => {
    setKeyword(searchParams.get("q") ?? "");
    setLocation(searchParams.get("location") ?? "");
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getJobs(query)
      .then((data) => {
        if (!cancelled) setResult(data);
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
  }, [query]);

  useEffect(() => {
    getJobFilters().then(setFilters).catch(() => setFilters(null));
  }, []);

  useEffect(() => {
    if (!user) {
      setSavedIds(new Set());
      return;
    }
    getSaved()
      .then((data) => setSavedIds(new Set(data.jobs.map((job) => job.id))))
      .catch(() => undefined);
  }, [user]);

  function updateParams(patch: Record<string, string | null>, resetPage = true) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    if (resetPage) next.delete("page");
    setSearchParams(next, { replace: true });
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    updateParams({ q: keyword.trim() || null, location: location.trim() || null });
  }

  async function toggleSave(job: Job) {
    if (!user) {
      toast.error("Sign in to save jobs.");
      return;
    }
    const isSaved = savedIds.has(job.id);
    try {
      if (isSaved) {
        await unsaveJob(job.id);
        setSavedIds((current) => {
          const next = new Set(current);
          next.delete(job.id);
          return next;
        });
        toast.success("Removed from saved jobs.");
      } else {
        await saveJob(job.id);
        setSavedIds((current) => new Set(current).add(job.id));
        toast.success("Job saved.");
      }
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function handleSaveAlert() {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/jobs?${searchParams.toString()}`)}`);
      return;
    }
    const parts = [
      query.country,
      query.workMode,
      query.eligibility,
      query.category,
      query.q,
      query.location,
    ].filter(Boolean);
    if (parts.length === 0) {
      toast.error("Select at least one filter or keyword before saving an alert.");
      return;
    }
    const defaultName = parts.join(" · ").slice(0, 60);
    setSavingAlert(true);
    try {
      await createAlert({
        name: defaultName,
        query: {
          q: query.q,
          location: query.location,
          workMode: query.workMode,
          country: query.country,
          eligibility: query.eligibility,
          eligibleFrom: query.eligibleFrom,
          category: query.category,
          source: query.source,
        },
      });
      toast.success(`Job alert "${defaultName}" saved to your dashboard.`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingAlert(false);
    }
  }

  const activeWorkMode =
    searchParams.get("workMode") ?? (searchParams.get("remote") === "1" ? "remote" : "");
  const activeCountry = searchParams.get("country") ?? "";
  const activeEligibility = searchParams.get("eligibility") ?? "";

  const activeFilterCount = [
    "remote",
    "workMode",
    "country",
    "eligibility",
    "eligibleFrom",
    "postedWithin",
    "category",
    "type",
    "source",
    "sort",
  ].filter((key) => searchParams.get(key)).length;

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Live Job Catalogue
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">
            Find your next opportunity
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {filters?.total ?? result?.total ?? 0} roles currently confirmed in their listed sources.
            {filters?.refreshedAt && (
              <span className="ml-1 text-slate-400">
                Last synced {new Date(filters.refreshedAt).toLocaleString()}.
              </span>
            )}
          </p>
        </div>
      </div>

      <form
        onSubmit={submitSearch}
        className="mt-6 flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-soft sm:flex-row"
      >
        <div className="flex flex-1 items-center gap-2 px-3">
          <Search className="h-5 w-5 shrink-0 text-slate-400" />
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="Search title, skill, language, or company"
            className="border-0 px-0 shadow-none focus:ring-0"
            aria-label="Search jobs"
          />
        </div>
        <div className="flex flex-1 items-center gap-2 border-t border-slate-100 px-3 sm:border-l sm:border-t-0">
          <SlidersHorizontal className="h-5 w-5 shrink-0 text-slate-400" />
          <Input
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="Rwanda, Kigali, or Worldwide"
            className="border-0 px-0 shadow-none focus:ring-0"
            aria-label="Location"
          />
        </div>
        <Button type="submit" variant="peach" className="shrink-0 font-bold">
          Search
        </Button>
      </form>

      {/* Quick Work Mode & Pathway bar */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {WORK_MODES.map((mode) => (
          <button
            key={mode.label}
            type="button"
            onClick={() => updateParams({ workMode: mode.value || null, remote: null })}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
              activeWorkMode === mode.value
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-brand-200 hover:text-brand-700"
            )}
          >
            {mode.label}
          </button>
        ))}

        <span className="mx-1 h-4 w-px bg-slate-200" aria-hidden="true" />

        <button
          type="button"
          onClick={() =>
            updateParams({
              country: activeCountry === "Rwanda" ? null : "Rwanda",
              sort: activeCountry === "Rwanda" ? null : "rwanda",
            })
          }
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
            activeCountry === "Rwanda"
              ? "border-peach-500 bg-peach-400 text-brand-900"
              : "border-slate-200 bg-white text-slate-600 hover:border-peach-300 hover:text-peach-700"
          )}
        >
          Rwanda Priority
        </button>

        <button
          type="button"
          onClick={() =>
            updateParams({
              eligibility: activeEligibility === "East Africa" ? null : "East Africa",
              sort: activeEligibility === "East Africa" ? null : "rwanda",
            })
          }
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
            activeEligibility === "East Africa"
              ? "border-peach-500 bg-peach-400 text-brand-900"
              : "border-slate-200 bg-white text-slate-600 hover:border-peach-300 hover:text-peach-700"
          )}
        >
          East Africa
        </button>

        <button
          type="button"
          onClick={() =>
            updateParams({
              eligibility: activeEligibility === "No Location Barrier" ? null : "No Location Barrier",
            })
          }
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
            activeEligibility === "No Location Barrier"
              ? "border-peach-500 bg-peach-400 text-brand-900"
              : "border-slate-200 bg-white text-slate-600 hover:border-peach-300 hover:text-peach-700"
          )}
        >
          No Location Barrier
        </button>

        <button
          type="button"
          disabled={savingAlert}
          onClick={handleSaveAlert}
          className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100 disabled:opacity-50"
        >
          <BellPlus className="h-3.5 w-3.5" />
          {savingAlert ? "Saving..." : "Save search alert"}
        </button>
      </div>

      <div className="mt-6 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Filter className="h-4 w-4 text-brand-600" /> Filters
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-brand-100 px-1.5 text-[11px] text-brand-700">
                    {activeFilterCount}
                  </span>
                )}
              </h2>
              {activeFilterCount > 0 && (
                <button
                  onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-ink"
                >
                  <X className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            <div className="mt-4 space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Country / Region</span>
              <Select
                value={activeCountry}
                onChange={(event) => updateParams({ country: event.target.value || null })}
              >
                <option value="">All countries</option>
                <option value="Rwanda">Rwanda</option>
                <option value="Worldwide">Worldwide</option>
                {(filters?.countries ?? [])
                  .filter((c) => c.value !== "Rwanda" && c.value !== "Worldwide")
                  .map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.value} ({item.count})
                    </option>
                  ))}
              </Select>
            </div>

            <div className="mt-4 space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Accessibility &amp; Pathway</span>
              <Select
                value={activeEligibility}
                onChange={(event) => updateParams({ eligibility: event.target.value || null })}
              >
                <option value="">Any pathway</option>
                {(filters?.eligibilityTags ?? []).map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </Select>
            </div>

            <div className="mt-4 space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Remote eligibility country</span>
              <Select
                value={searchParams.get("eligibleFrom") ?? ""}
                onChange={(event) => updateParams({ eligibleFrom: event.target.value || null })}
              >
                <option value="">Any / not specified</option>
                {["Rwanda", "Kenya", "Uganda", "Tanzania", "Burundi", "DR Congo", "Ethiopia"].map((country) => (
                  <option key={country} value={country}>{country}</option>
                ))}
              </Select>
              <p className="text-[11px] leading-relaxed text-slate-400">
                This strict filter shows only listings whose source names the selected country. Unknown restrictions are left out.
              </p>
            </div>

            <div className="mt-4 space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Posted within</span>
              <Select
                value={searchParams.get("postedWithin") ?? ""}
                onChange={(event) => updateParams({ postedWithin: event.target.value || null })}
              >
                <option value="">Any time</option>
                <option value="24h">Last 24 hours</option>
                <option value="7d">Past 7 days</option>
                <option value="30d">Past 30 days</option>
              </Select>
            </div>

            <div className="mt-4 space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Category</span>
              <Select
                value={searchParams.get("category") ?? ""}
                onChange={(event) => updateParams({ category: event.target.value || null })}
              >
                <option value="">All categories</option>
                {(filters?.categories ?? []).map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.value} ({item.count})
                  </option>
                ))}
              </Select>
            </div>

            <div className="mt-4 space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Job type</span>
              <Select
                value={searchParams.get("type") ?? ""}
                onChange={(event) => updateParams({ type: event.target.value || null })}
              >
                <option value="">Any type</option>
                {(filters?.types ?? []).map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.value}
                  </option>
                ))}
              </Select>
            </div>

            <div className="mt-4 space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Feed source</span>
              <Select
                value={searchParams.get("source") ?? ""}
                onChange={(event) => updateParams({ source: event.target.value || null })}
              >
                <option value="">All sources</option>
                {(filters?.sources ?? []).map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.value} ({item.count})
                  </option>
                ))}
              </Select>
            </div>

            <div className="mt-4 space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Sort by</span>
              <Select
                value={searchParams.get("sort") ?? "newest"}
                onChange={(event) => updateParams({ sort: event.target.value }, false)}
              >
                <option value="newest">Newest first</option>
                <option value="rwanda">Rwanda &amp; East Africa priority</option>
                <option value="company">Company A–Z</option>
                <option value="oldest">Oldest first</option>
              </Select>
            </div>
          </div>

          <p className="px-1 text-[11px] leading-relaxed text-slate-400">
            External listings are hidden after 72 hours without a source check. A source check confirms the listing was present in a feed; it does not guarantee hiring eligibility or legitimacy. Confirm details on the original posting and never pay to apply.
          </p>
        </aside>

        <section>
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-64" />
              ))}
            </div>
          ) : result && result.jobs.length > 0 ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {result.jobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    saved={savedIds.has(job.id)}
                    onToggleSave={toggleSave}
                  />
                ))}
              </div>

              {result.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm">
                  <span className="text-slate-500">
                    Page {result.page} of {result.totalPages} · {result.total} roles
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={result.page <= 1}
                      onClick={() => updateParams({ page: String(result.page - 1) }, false)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!result.hasMore}
                      onClick={() => updateParams({ page: String(result.page + 1) }, false)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title={
                activeCountry === "Rwanda"
                  ? "No open Rwanda roles in the latest source check"
                  : "No roles match that search"
              }
              description={
                activeCountry === "Rwanda"
                  ? "The catalogue checks current public listings from MIFOTRA and Job in Rwanda, plus Save the Children’s public careers feed. Check the original advert for eligibility and confirm it is still open before applying."
                  : "Try a broader keyword, switch work mode, or clear a filter — new listings are synced every 2 hours automatically."
              }
              action={
                <Button
                  variant="secondary"
                  onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}
                >
                  Clear all filters
                </Button>
              }
            />
          )}
          {activeCountry === "Rwanda" && (
            <div className="mt-4 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm text-brand-950">
              <h2 className="font-semibold">Check Rwanda’s official and local job boards</h2>
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 underline underline-offset-2">
                <li><a href="https://www.recruitment.mifotra.gov.rw/" target="_blank" rel="noreferrer">MIFOTRA public-service vacancies</a></li>
                <li><a href="https://www.jobinrwanda.com/" target="_blank" rel="noreferrer">Job in Rwanda</a></li>
                <li><a href="https://www.savethechildren.net/rwanda/rwanda-jobs?country=100000854744229" target="_blank" rel="noreferrer">Save the Children Rwanda jobs</a></li>
              </ul>
              <p className="mt-2 text-xs leading-relaxed text-brand-800">Always confirm that the vacancy is still open on the original page. Save the Children notes that some national country-office roles may not appear in its global careers listings.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
