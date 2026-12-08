import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  KeyRound,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import {
  changePassword,
  deleteAccount,
  exportAccount,
  updateProfile,
  type CvData,
  type CvEducation,
  type CvExperience,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import CvPreview from "@/components/CvPreview";
import { Badge, Button, Card, Field, Input, Textarea } from "@/components/ui";
import { cn } from "@/lib/format";

const COMMON_LANGUAGES = ["English", "French", "Kinyarwanda", "Swahili", "Arabic"];

const EMPTY_CV: CvData = {
  summary: "",
  experience: [],
  education: [],
  certifications: [],
};

export default function Profile() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: user?.name ?? "",
    headline: user?.headline ?? "",
    location: user?.location ?? "",
    skills: user?.skills ?? "",
    languages: user?.languages ?? "",
    phone: user?.phone ?? "",
    resumeUrl: user?.resumeUrl ?? "",
    portfolioUrl: user?.portfolioUrl ?? "",
    linkedinUrl: user?.linkedinUrl ?? "",
    bio: user?.bio ?? "",
  });

  const [cv, setCv] = useState<CvData>(user?.cvData ?? EMPTY_CV);
  const [certText, setCertText] = useState((user?.cvData?.certifications ?? []).join(", "));
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changing, setChanging] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleLanguage(lang: string) {
    const current = form.languages
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.some((l) => l.toLowerCase() === lang.toLowerCase());
    const next = exists
      ? current.filter((l) => l.toLowerCase() !== lang.toLowerCase())
      : [...current, lang];
    update("languages", next.join(", "));
  }

  function addExperience() {
    setCv((prev) => ({
      ...prev,
      experience: [...prev.experience, { role: "", company: "", period: "", details: "" }],
    }));
  }

  function updateExperience(index: number, patch: Partial<CvExperience>) {
    setCv((prev) => ({
      ...prev,
      experience: prev.experience.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function removeExperience(index: number) {
    setCv((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== index),
    }));
  }

  function addEducation() {
    setCv((prev) => ({
      ...prev,
      education: [...prev.education, { degree: "", school: "", year: "" }],
    }));
  }

  function updateEducation(index: number, patch: Partial<CvEducation>) {
    setCv((prev) => ({
      ...prev,
      education: prev.education.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function removeEducation(index: number) {
    setCv((prev) => ({
      ...prev,
      education: prev.education.filter((_, i) => i !== index),
    }));
  }

  const parsedCv: CvData = {
    ...cv,
    certifications: certText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await updateProfile({
        ...form,
        cvData: parsedCv,
      });
      setUser(result.user);
      toast.success("Profile and CV saved.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function handlePrintCv() {
    setShowPreview(true);
    setTimeout(() => {
      window.print();
    }, 100);
  }

  async function password(event: FormEvent) {
    event.preventDefault();
    setChanging(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      toast.success("Password updated.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setChanging(false);
    }
  }

  async function handleExportData() {
    setExporting(true);
    try {
      const payload = await exportAccount();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `talenthub-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Your account data has been downloaded.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount(event: FormEvent) {
    event.preventDefault();
    if (!window.confirm("Permanently delete your TalentHub account, CV, saved jobs, alerts, and applications? This cannot be undone.")) {
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount(deletePassword);
      setUser(null);
      toast.success("Your account has been deleted.");
      navigate("/");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  const activeLangs = new Set(
    form.languages
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <UserRound className="h-6 w-6" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Your profile &amp; CV
            </h1>
            <p className="text-sm text-slate-600">
              {user?.email}{" "}
              {user?.role === "admin" && (
                <Badge tone="brand" className="ml-1">
                  Administrator
                </Badge>
              )}
              {user?.hasBuiltCv && (
                <Badge tone="peach" className="ml-1">
                  Built-In CV Ready
                </Badge>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowPreview((v) => !v)}
          >
            <Eye className="h-4 w-4" /> {showPreview ? "Hide CV preview" : "Preview CV"}
          </Button>
          <Button type="button" variant="peach" size="sm" onClick={handlePrintCv}>
            <Printer className="h-4 w-4" /> Download / Print PDF
          </Button>
        </div>
      </div>

      {showPreview && (
        <div className="mt-6">
          <CvPreview
            name={form.name}
            email={user?.email ?? ""}
            headline={form.headline}
            location={form.location}
            phone={form.phone}
            skills={form.skills}
            languages={form.languages}
            portfolioUrl={form.portfolioUrl}
            linkedinUrl={form.linkedinUrl}
            cv={parsedCv}
          />
        </div>
      )}

      <form onSubmit={save} className="mt-7 space-y-6">
        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900">Basics &amp; Languages</h2>
          <p className="mt-1 text-sm text-slate-500">
            Used for job matching and shown when you apply with your TalentHub CV.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required>
              <Input
                required
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
              />
            </Field>
            <Field label="Email">
              <Input value={user?.email ?? ""} disabled />
            </Field>
            <Field label="Professional headline" className="sm:col-span-2">
              <Input
                value={form.headline}
                onChange={(event) => update("headline", event.target.value)}
                placeholder="Customer Support Specialist · Logistics & Operations"
              />
            </Field>
            <Field label="Location">
              <Input
                value={form.location}
                onChange={(event) => update("location", event.target.value)}
                placeholder="Kigali, Rwanda · Open to remote"
              />
            </Field>
            <Field label="Phone" hint="Optional, shared only with reviewers.">
              <Input
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                placeholder="+250 ..."
              />
            </Field>

            <div className="sm:col-span-2">
              <span className="block text-sm font-medium text-slate-700">Spoken languages</span>
              <p className="mt-0.5 text-xs text-slate-500">
                Select languages you speak to automatically match multilingual roles.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {COMMON_LANGUAGES.map((lang) => {
                  const selected = activeLangs.has(lang.toLowerCase());
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => toggleLanguage(lang)}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                        selected
                          ? "border-brand-600 bg-brand-600 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:border-brand-200 hover:text-brand-700"
                      )}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>
              <Input
                className="mt-2.5"
                value={form.languages}
                onChange={(event) => update("languages", event.target.value)}
                placeholder="English, French, Kinyarwanda, Swahili"
              />
            </div>

            <Field
              label="Skills"
              className="sm:col-span-2"
              hint="Comma separated. e.g. Customer support, Data entry, React, Logistics, Excel"
            >
              <Input
                value={form.skills}
                onChange={(event) => update("skills", event.target.value)}
                placeholder="Customer support, Operations, Excel, Communication"
              />
            </Field>
            <Field label="About you" className="sm:col-span-2">
              <Textarea
                rows={4}
                value={form.bio}
                onChange={(event) => update("bio", event.target.value)}
                placeholder="A short summary of your background, strengths, and the roles you are looking for."
              />
            </Field>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-slate-900">
                <FileText className="h-5 w-5 text-brand-600" /> Built-In CV / Resume Builder
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Build your CV right here — no external Google Drive or PDF hosting link required to apply.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-5">
            <Field
              label="CV Professional Summary"
              hint="Concise 2–4 sentences tailored for employers."
            >
              <Textarea
                rows={3}
                value={cv.summary}
                onChange={(event) => setCv((prev) => ({ ...prev, summary: event.target.value }))}
                placeholder="Detail-oriented operations and customer support specialist based in Kigali with 3+ years of experience..."
              />
            </Field>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Work Experience</span>
                <Button type="button" variant="secondary" size="sm" onClick={addExperience}>
                  <Plus className="h-3.5 w-3.5" /> Add experience
                </Button>
              </div>
              {cv.experience.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">
                  No work experience added yet. Click &quot;Add experience&quot; to include roles, volunteering, or internships.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {cv.experience.map((exp, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Role #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeExperience(idx)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Input
                          value={exp.role}
                          onChange={(e) => updateExperience(idx, { role: e.target.value })}
                          placeholder="Job title (e.g. Support Coordinator)"
                        />
                        <Input
                          value={exp.company}
                          onChange={(e) => updateExperience(idx, { company: e.target.value })}
                          placeholder="Organization / Company"
                        />
                        <Input
                          value={exp.period}
                          onChange={(e) => updateExperience(idx, { period: e.target.value })}
                          placeholder="2023 – Present"
                        />
                      </div>
                      <Textarea
                        rows={2}
                        value={exp.details}
                        onChange={(e) => updateExperience(idx, { details: e.target.value })}
                        placeholder="Key responsibilities and measurable achievements..."
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Education</span>
                <Button type="button" variant="secondary" size="sm" onClick={addEducation}>
                  <Plus className="h-3.5 w-3.5" /> Add education
                </Button>
              </div>
              {cv.education.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">
                  No education added yet. Click &quot;Add education&quot; to list degrees, diplomas, or training programs.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {cv.education.map((edu, idx) => (
                    <div
                      key={idx}
                      className="grid items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-[1fr_1fr_120px_auto]"
                    >
                      <Input
                        value={edu.degree}
                        onChange={(e) => updateEducation(idx, { degree: e.target.value })}
                        placeholder="Degree or certificate"
                      />
                      <Input
                        value={edu.school}
                        onChange={(e) => updateEducation(idx, { school: e.target.value })}
                        placeholder="School or institution"
                      />
                      <Input
                        value={edu.year}
                        onChange={(e) => updateEducation(idx, { year: e.target.value })}
                        placeholder="Year"
                      />
                      <button
                        type="button"
                        onClick={() => removeEducation(idx)}
                        className="inline-flex items-center justify-center rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                        aria-label="Remove education"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Field
              label="Certifications &amp; Training"
              hint="Comma separated (e.g. Google IT Support, Humanitarian Logistics Certificate)"
            >
              <Input
                value={certText}
                onChange={(event) => setCertText(event.target.value)}
                placeholder="Google IT Support, UNHCR Community Leadership"
              />
            </Field>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900">External Links (Optional)</h2>
          <p className="mt-1 text-sm text-slate-500">
            Optional if you already have an external PDF, portfolio, or LinkedIn profile.
          </p>

          <div className="mt-5 grid gap-4">
            <Field label="External resume link" hint="Optional — Google Drive, Dropbox, or PDF URL.">
              <Input
                type="url"
                value={form.resumeUrl}
                onChange={(event) => update("resumeUrl", event.target.value)}
                placeholder="https://drive.google.com/file/..."
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Portfolio">
                <Input
                  type="url"
                  value={form.portfolioUrl}
                  onChange={(event) => update("portfolioUrl", event.target.value)}
                  placeholder="https://yourportfolio.com"
                />
              </Field>
              <Field label="LinkedIn">
                <Input
                  type="url"
                  value={form.linkedinUrl}
                  onChange={(event) => update("linkedinUrl", event.target.value)}
                  placeholder="https://linkedin.com/in/..."
                />
              </Field>
            </div>
          </div>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" size="lg" onClick={handlePrintCv}>
            <Printer className="h-4 w-4" /> Print / Save PDF
          </Button>
          <Button type="submit" loading={saving} size="lg">
            <CheckCircle2 className="h-4 w-4" /> Save profile &amp; CV
          </Button>
        </div>
      </form>

      <Card className="mt-6 p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-slate-900">
          <KeyRound className="h-5 w-5 text-brand-600" /> Password
        </h2>
        <form onSubmit={password} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Current password" required>
            <Input
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </Field>
          <Field label="New password" hint="At least 15 characters." required>
            <Input
              type="password"
              minLength={15}
              maxLength={200}
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary" loading={changing}>
              Update password
            </Button>
          </div>
        </form>
      </Card>

      <Card className="mt-6 border-slate-200 p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-slate-900">
          <ShieldAlert className="h-5 w-5 text-brand-600" /> Data &amp; Privacy Controls
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Your profile and built-in CV are private to your account and only shared when you submit an application.
          You can download a copy of your personal data or permanently delete your account at any time.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <p className="text-sm font-semibold text-slate-900">Export personal data</p>
            <p className="text-xs text-slate-500">
              Downloads your profile, CV data, applications, saved jobs, and saved alerts as JSON.
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" loading={exporting} onClick={handleExportData}>
            <Download className="h-4 w-4" /> Download my data
          </Button>
        </div>

        <form onSubmit={handleDeleteAccount} className="mt-5 space-y-3">
          <div>
            <p className="text-sm font-semibold text-rose-700">Delete account permanently</p>
            <p className="text-xs text-slate-500">
              Removes your profile, CV, active sessions, saved jobs, alerts, and applications from TalentHub.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Confirm current password" className="min-w-[240px] flex-1" required>
              <Input
                type="password"
                autoComplete="current-password"
                required
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                placeholder="Enter your password"
              />
            </Field>
            <Button type="submit" variant="danger" size="md" loading={deleting}>
              <Trash2 className="h-4 w-4" /> Delete account
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
