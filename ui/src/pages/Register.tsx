import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { safeInternalPath } from "@/lib/navigation";
import PasswordInput from "@/components/PasswordInput";
import { Button, Card, Field, Input } from "@/components/ui";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeInternalPath(searchParams.get("next") || "/dashboard");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [headline, setHeadline] = useState("");
  const [password, setPassword] = useState("");
  const [adminInvite, setAdminInvite] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        headline: headline.trim(),
        adminInvite: adminInvite.trim() || undefined,
      });
      if (result.firstAdmin) {
        toast.success("Account created. You are the first user, so you are the administrator.");
        navigate("/admin", { replace: true });
        return;
      }
      toast.success("Welcome to TalentHub. Let's find your next role.");
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create your account. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-16">
      <div className="text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <UserPlus className="h-5 w-5" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-slate-900">
          Create your account
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          One profile, every application. Free for members of our community.
        </p>
      </div>

      <Card className="mt-6 p-6 sm:p-7">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Full name" required>
            <Input
              required
              minLength={2}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Valentin Zirimwabagabo"
            />
          </Field>
          <Field label="Email address" required>
            <Input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </Field>
          <Field label="Professional headline" hint="Optional. e.g. Frontend developer · React, TypeScript">
            <Input
              value={headline}
              onChange={(event) => setHeadline(event.target.value)}
              placeholder="Frontend developer"
            />
          </Field>
          <Field label="Password" hint="At least 15 characters." required>
            <PasswordInput
              minLength={15}
              maxLength={200}
              required
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Choose a password"
            />
          </Field>

          <div>
            <button
              type="button"
              onClick={() => setShowInvite((open) => !open)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              {showInvite ? "Hide admin invite" : "Have an admin invite code?"}
            </button>
            {showInvite && (
              <div className="mt-2">
                <Input
                  value={adminInvite}
                  onChange={(event) => setAdminInvite(event.target.value)}
                  placeholder="Admin invite code"
                />
              </div>
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
            We only collect what you provide to manage your profile, CV, saved alerts, and applications. We never ask for refugee IDs or asylum documents, and you can export or delete your account at any time from your Profile.
          </p>

          <Button type="submit" className="w-full" size="lg" loading={loading}>
            Create account <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Already a member?{" "}
          <Link
            to={`/login${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="font-semibold text-brand-600 hover:text-brand-700"
          >
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
