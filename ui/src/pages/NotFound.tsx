import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Compass className="h-7 w-7" />
      </span>
      <h1 className="mt-5 font-display text-3xl font-extrabold text-slate-900">Page not found</h1>
      <p className="mt-2 text-sm text-slate-600">
        The page you were looking for has moved or no longer exists.
      </p>
      <div className="mt-6 flex gap-2">
        <Link to="/">
          <Button>Back home</Button>
        </Link>
        <Link to="/jobs">
          <Button variant="secondary">Browse jobs</Button>
        </Link>
      </div>
    </div>
  );
}
