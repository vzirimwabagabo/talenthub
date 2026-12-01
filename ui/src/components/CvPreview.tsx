import type { CvData } from "@/lib/api";

type CvPreviewProps = {
  name: string;
  email: string;
  headline: string;
  location: string;
  phone: string;
  skills: string;
  languages: string;
  portfolioUrl: string;
  linkedinUrl: string;
  cv: CvData;
};

export default function CvPreview({
  name,
  email,
  headline,
  location,
  phone,
  skills,
  languages,
  portfolioUrl,
  linkedinUrl,
  cv,
}: CvPreviewProps) {
  const skillList = skills
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const langList = languages
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="cv-print-sheet rounded-2xl border border-slate-200 bg-white p-8 text-slate-800 shadow-soft">
      {/* Header */}
      <header className="border-b-2 border-brand-700 pb-5">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-brand-900">
          {name || "Candidate Name"}
        </h2>
        {headline && (
          <p className="mt-1 text-sm font-semibold text-brand-700">{headline}</p>
        )}
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          {email && <span>{email}</span>}
          {phone && <span>{phone}</span>}
          {location && <span>{location}</span>}
          {linkedinUrl && <span>{linkedinUrl}</span>}
          {portfolioUrl && <span>{portfolioUrl}</span>}
        </div>
      </header>

      {/* Summary */}
      {cv.summary.trim() && (
        <section className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700">
            Professional Summary
          </h3>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {cv.summary}
          </p>
        </section>
      )}

      {/* Languages & Skills */}
      {(langList.length > 0 || skillList.length > 0) && (
        <section className="mt-5 grid gap-4 sm:grid-cols-2">
          {langList.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700">
                Languages
              </h3>
              <p className="mt-1.5 text-sm text-slate-700">{langList.join(" · ")}</p>
            </div>
          )}
          {skillList.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700">
                Core Skills
              </h3>
              <p className="mt-1.5 text-sm text-slate-700">{skillList.join(" · ")}</p>
            </div>
          )}
        </section>
      )}

      {/* Experience */}
      {cv.experience.length > 0 && (
        <section className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700">
            Work Experience
          </h3>
          <div className="mt-2.5 space-y-4">
            {cv.experience.map((exp, idx) => (
              <div key={idx}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    {exp.role || "Role"}
                    {exp.company ? ` — ${exp.company}` : ""}
                  </p>
                  {exp.period && (
                    <span className="text-xs font-medium text-slate-500">{exp.period}</span>
                  )}
                </div>
                {exp.details && (
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                    {exp.details}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Education */}
      {cv.education.length > 0 && (
        <section className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700">
            Education
          </h3>
          <div className="mt-2 space-y-2">
            {cv.education.map((edu, idx) => (
              <div key={idx} className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-slate-900">{edu.degree}</span>
                  {edu.school && <span className="text-sm text-slate-600"> · {edu.school}</span>}
                </div>
                {edu.year && <span className="text-xs text-slate-500">{edu.year}</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Certifications */}
      {cv.certifications.length > 0 && (
        <section className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700">
            Certifications &amp; Training
          </h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-slate-700">
            {cv.certifications.map((cert, idx) => (
              <li key={idx}>{cert}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
