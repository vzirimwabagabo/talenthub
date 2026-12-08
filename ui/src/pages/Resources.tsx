import { ExternalLink, ShieldCheck, WalletCards, BriefcaseBusiness, HeartHandshake } from "lucide-react";
import { Card } from "@/components/ui";

const resources = [
  { title: "Work rights in Rwanda", organization: "UNHCR Rwanda", description: "Read current guidance on working in Rwanda, including rules and documents that may apply to your situation.", href: "https://help.unhcr.org/rwanda/services/work/", icon: ShieldCheck },
  { title: "Rwanda Civil Service Recruitment Portal", organization: "MIFOTRA", description: "Check public service vacancies and application deadlines on the official government portal.", href: "https://www.recruitment.mifotra.gov.rw/", icon: BriefcaseBusiness },
  { title: "UNHCR careers", organization: "UNHCR", description: "Find vacancies and official application guidance directly from UNHCR.", href: "https://www.unhcr.org/careers-unhcr", icon: HeartHandshake },
  { title: "Humanitarian jobs", organization: "ReliefWeb", description: "Browse humanitarian vacancies. Check the original posting for location, eligibility, and closing date.", href: "https://reliefweb.int/jobs", icon: BriefcaseBusiness },
  { title: "Work and income guidance", organization: "UNHCR Help", description: "Learn why work rules vary by country and where to find support. Legitimate employers should not charge applicants to apply.", href: "https://help.unhcr.org/global/work-and-income/", icon: WalletCards },
];

export default function Resources() {
  return <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-10">
    <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">Trusted guidance</p>
    <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-slate-900">Work and support resources</h1>
    <p className="mt-3 max-w-3xl text-slate-600">These links go to organizations that publish employment, work-rights, or humanitarian job information. Guidance can change; check the source and your own situation before acting.</p>
    <Card className="mt-6 border-amber-200 bg-amber-50 p-5 text-sm leading-relaxed text-amber-950"><strong>Protect yourself from job scams.</strong> Do not pay an employer or recruiter to apply, get an interview, or receive a job offer. Check that the application link uses the employer’s official site, and never send identity or immigration documents to an unverified contact.</Card>
    <div className="mt-6 grid gap-4 md:grid-cols-2">{resources.map(({ title, organization, description, href, icon: Icon }) => <Card key={title} className="p-5">
      <Icon aria-hidden="true" className="h-5 w-5 text-brand-700" /><p className="mt-3 text-xs font-semibold uppercase tracking-wide text-brand-700">{organization}</p><h2 className="mt-1 font-display text-lg font-bold text-slate-900">{title}</h2><p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
      <a href={href} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 underline underline-offset-4">Open official resource <ExternalLink aria-hidden="true" className="h-4 w-4" /></a>
    </Card>)}</div>
    <p className="mt-6 text-xs leading-relaxed text-slate-500">TalentHub links to these resources for convenience and does not decide anyone’s legal work eligibility. Rules depend on the country and individual circumstances. You do not need to share refugee or asylum documents with TalentHub to browse jobs.</p>
  </div>;
}
