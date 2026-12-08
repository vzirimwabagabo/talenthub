import { Link } from "react-router-dom";
import { Card } from "@/components/ui";

const sections = [
  {
    title: "Information TalentHub uses",
    body: "TalentHub uses the name and email address you provide for your account. If you choose to build a profile or apply to an opportunity hosted on TalentHub, it also processes the profile, CV, and application details you enter. Saved jobs, alerts, job reports, and security records are stored to provide those features and protect the service.",
  },
  {
    title: "Sensitive information",
    body: "TalentHub does not ask for refugee registration numbers, asylum records, passport numbers, or government identity documents. Please do not add those details to your profile or CV. Job eligibility labels describe the job; they do not identify your immigration or refugee status.",
  },
  {
    title: "How information is used and shared",
    body: "Information is used to sign you in, maintain your profile and applications, show saved roles and alerts, and protect the service. Authorized administrators can view account and application information when needed to operate TalentHub. TalentHub does not sell personal information or use it for targeted advertising. When you follow an external application link, the destination site receives information according to its own practices.",
  },
  {
    title: "Password safety check",
    body: "When you choose or change a password, TalentHub checks it against known breached passwords using Have I Been Pwned’s range service. The password is not sent. The service receives only the first five characters of its SHA-1 hash, with response padding enabled, along with ordinary request metadata such as the hosting service’s network address. This check is separate from the strong password hash stored by TalentHub.",
  },
  {
    title: "Hosting and service providers",
    body: "TalentHub runs on Cloudflare Workers and stores application data in its configured Neon Postgres database. The exact database region and backup settings depend on the project configuration and must be confirmed by the operator. Job listings are fetched from their credited public sources. No third-party analytics or advertising cookies are intentionally enabled.",
  },
  {
    title: "Cookies and browser storage",
    body: "When you sign in, TalentHub sets a first-party th_session cookie so the site can recognize your session. It is HttpOnly (JavaScript cannot read it), Secure on HTTPS, SameSite=Lax, scoped to the site, and expires after 30 days; signing out clears it. TalentHub does not use advertising or analytics cookies. You can accept essential cookies or ignore optional cookies; because optional tracking is not enabled, both choices keep advertising and analytics cookies off. Your browser's local storage remembers this choice; it is not an authentication token and is not sent to the server. You can clear cookies or site storage in your browser settings, though clearing the session cookie signs you out.",
  },
  {
    title: "Retention and your choices",
    body: "Administrator security and moderation audit records are retained for up to 365 days, then removed by scheduled cleanup. These records may contain account identifiers; exported copies should be stored privately. Account and profile data is kept until you delete your account. You can review, export, correct, or delete information using your profile and account controls. Some moderation records may be kept in de-identified form to preserve the safety of job listings.",
  },
  {
    title: "Security and limits",
    body: "TalentHub uses encrypted connections, password hashing, access checks, and abuse limits. No online service can promise perfect security. Use a unique password, sign out on shared devices, and avoid putting identity documents or other highly sensitive details in your CV.",
  },
];

export default function Privacy() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
      <header className="max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">Your information</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-slate-950">Privacy at TalentHub</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Plain-language summary of the data TalentHub uses and the choices available to you.</p>
      </header>

      <Card className="mt-6 border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
        This notice describes current product behavior. Before treating it as the final legal privacy notice, the operator must add its legal name and privacy contact, confirm hosting and backup locations, and get jurisdiction-specific review.
      </Card>

      <div className="mt-6 space-y-4">
        {sections.map((section) => (
          <Card key={section.title} className="p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">{section.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{section.body}</p>
          </Card>
        ))}
      </div>

      <p className="mt-6 text-sm leading-6 text-slate-600">
        To manage your account, visit <Link to="/profile" className="font-semibold text-brand-700 underline">Profile</Link>. You can browse jobs without creating an account at <Link to="/jobs" className="font-semibold text-brand-700 underline">Browse jobs</Link>.
      </p>
    </div>
  );
}
