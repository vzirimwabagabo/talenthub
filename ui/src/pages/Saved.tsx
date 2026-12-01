import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bookmark, BookmarkX } from "lucide-react";
import { toast } from "sonner";
import { getSaved, unsaveJob, type Job } from "@/lib/api";
import JobCard from "@/components/JobCard";
import { Button, EmptyState, Skeleton } from "@/components/ui";

export default function Saved() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<Job[] | null>(null);

  useEffect(() => {
    getSaved()
      .then((result) => setJobs(result.jobs))
      .catch((err: Error) => {
        toast.error(err.message);
        setJobs([]);
      });
  }, []);

  async function remove(job: Job) {
    try {
      await unsaveJob(job.id);
      setJobs((current) => (current ?? []).filter((item) => item.id !== job.id));
      toast.success("Removed from saved jobs.");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Your shortlist
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-slate-900">
            Saved jobs
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Roles you bookmarked. Apply when you are ready — before they close.
          </p>
        </div>
        <Button variant="secondary" onClick={() => navigate("/jobs")}>
          Browse jobs
        </Button>
      </div>

      <div className="mt-7">
        {jobs === null ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-64" />
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="h-6 w-6" />}
            title="Nothing saved yet"
            description="Tap the bookmark icon on any job to keep it here for later."
            action={<Button onClick={() => navigate("/jobs")}>Find jobs to save</Button>}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {jobs.map((job) => (
              <div key={job.id} className="relative">
                <JobCard job={job} saved onToggleSave={(item) => remove(item)} />
                <span className="pointer-events-none absolute bottom-4 left-5 inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <BookmarkX className="h-3 w-3" /> Click bookmark to remove
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
