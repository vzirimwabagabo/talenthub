import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { safeInternalPath } from "@/lib/navigation";
import PasswordInput from "@/components/PasswordInput";
import { Button, Card, Field, Input } from "@/components/ui";

export default function Login({ adminOnly = false }: { adminOnly?: boolean }) {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedNext = searchParams.get("next") || "/dashboard";
  const next = adminOnly ? "/admin" : safeInternalPath(requestedNext, "/dashboard");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const user = await login(email.trim(), password);
      if (adminOnly && user.role !== "admin") {
        await logout();
        setError("This account does not have administrator access.");
        return;
      }
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign in failed. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-16">
      <div className="text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <LockKeyhole className="h-5 w-5" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-slate-900">
          {adminOnly ? "Administrator sign in" : "Welcome back"}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {adminOnly
            ? "Sign in with an administrator account to manage TalentHub."
            : "Sign in to apply, save roles and track your applications."}
        </p>
      </div>

      <Card className="mt-6 p-6 sm:p-7">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email address" required>
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </Field>
          <Field label="Password" required>
            <PasswordInput
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
            />
          </Field>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" size="lg" loading={loading}>
            Sign in <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        {adminOnly ? (
          <p className="mt-5 text-center text-sm text-slate-600"><Link to="/" className="font-semibold text-brand-600 hover:text-brand-700">Return to TalentHub</Link></p>
        ) : (
          <p className="mt-5 text-center text-sm text-slate-600">
            New here?{" "}
            <Link
              to={`/register${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`}
              className="font-semibold text-brand-600 hover:text-brand-700"
            >
              Create an account
            </Link>
          </p>
        )}
      </Card>
    </div>
  );
}
