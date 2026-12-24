import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AutoGrowTextarea, CountedInput } from "@/components/TextFields";
import { FIELD_LIMITS } from "../../server/field-limits.ts";
import { supabase } from "@/integrations/supabase/client";
import { api } from "@/lib/api";
import { HoursGrid } from "@/components/HoursGrid";
import { OfficeSections } from "@/components/OfficeSections";
import { fieldSlug, issueFor, issueSummary, officeIssues } from "@/lib/office-fields";
import { hoursTextFromWeek, weekFromHoursText, type HourDay } from "../../server/practice-hours.ts";
import { CoverageMeter } from "@/components/CoverageMeter";
import { ServiceChecklist } from "@/components/ServiceChecklist";
import { WIZARD_STEPS } from "@/lib/coverage";
import { emptyProfile, profileFromUnknown, type OfficeProfile } from "@/lib/office-profile";
import { practiceDb } from "@/lib/practice-db";

type Draft = {
  name: string;
  phone: string;
  address: string;
  hours: string;
  services: string[];
  insurance: string[];
  directions: string;
  bookingNote: string;
  about: string;
};

const empty: Draft = {
  name: "",
  phone: "",
  address: "",
  hours: "",
  services: [],
  insurance: [],
  directions: "",
  bookingNote: "",
  about: "",
};

function shown(value: string | null | undefined): string {
  const text = (value || "").trim();
  if (!text || /^pending\b/i.test(text)) return "";
  return text;
}

export default function Onboarding() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedStep = wizardStep(searchParams.get("step"));
  const focusId = searchParams.get("focus") || "";
  const [clinicId, setClinicId] = useState("");
  const [status, setStatus] = useState("");
  const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<Draft>(empty);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [found, setFound] = useState<Record<string, boolean>>({});
  const [week, setWeek] = useState<HourDay[]>(() => weekFromHoursText(""));
  const [profile, setProfile] = useState<OfficeProfile>(() => emptyProfile());
  const [step, setStep] = useState(0);
  const [findings, setFindings] = useState<{ field: string; label: string; value: string; snippet: string; url: string; confidence: number }[]>([]);
  const [diffs, setDiffs] = useState<{ field: keyof Draft; label: string; current: string; incoming: string }[]>([]);
  const draftRef = useRef(draft);
  const urlRef = useRef(url);
  const dirtyRef = useRef(dirty);
  const clinicRef = useRef("");
  const profileRef = useRef(profile);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  draftRef.current = draft;
  urlRef.current = url;
  dirtyRef.current = dirty;
  clinicRef.current = clinicId;
  profileRef.current = profile;

  function persist(next: Draft, website: string, live: boolean): Promise<string | null> {
    const job = saveQueue.current.then(async () => {
      const id = clinicRef.current;
      if (!id) return "Still loading your office.";
      const issues = officeIssues(next);
      const update: Record<string, unknown> = {
        name: next.name,
        phone: next.phone,
        address: next.address,
        office_hours: next.hours,
        services_offered: next.services,
        insurance_accepted: next.insurance,
        directions: next.directions,
        booking_note: next.bookingNote || [profileRef.current.booking.method, profileRef.current.booking.url, profileRef.current.booking.cancelNote].filter(Boolean).join(". "),
        about: next.about,
        emergency_instructions: profileRef.current.emergency.instructions || undefined,
        profile: profileRef.current,
        website_url: website,
        updated_at: new Date().toISOString(),
      };
      if (live) update.onboarding_complete = true;
      else if (issues.length > 0) update.onboarding_complete = false;
      const { error: updateError } = await practiceDb()
        .from("clinics")
        .update(update)
        .eq("clinic_id", id);
      if (updateError) return updateError.message || "Could not save. Try again.";
      if (live) {
        const { error: liveError } = await (supabase as unknown as {
          rpc: (fn: string, args: { p_clinic_id: string }) => Promise<{ error: { message: string } | null }>;
        }).rpc("set_practice_live", { p_clinic_id: id });
        if (liveError) return liveError.message || "Could not turn the chat on.";
      }
      return null;
    });
    saveQueue.current = job.then(() => undefined, () => undefined);
    return job;
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        navigate("/login");
        return;
      }
      const { data: clinicData } = await practiceDb()
        .from("clinics")
        .select("*")
        .eq("user_id", data.session.user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const clinic = clinicData as {
        clinic_id: string;
        subscription_status: string | null;
        website_url: string | null;
        name: string;
        phone: string;
        address: string;
        office_hours: string;
        services_offered: string[] | null;
        insurance_accepted: string[] | null;
        directions: string | null;
        booking_note: string | null;
        about: string | null;
        emergency_instructions?: string | null;
        profile?: unknown;
      } | null;
      if (!clinic) {
        navigate("/signup");
        return;
      }
      setClinicId(clinic.clinic_id);
      setStatus(clinic.subscription_status || "");
      setUrl(shown(clinic.website_url));
      setDraft({
        name: shown(clinic.name),
        phone: shown(clinic.phone),
        address: shown(clinic.address),
        hours: shown(clinic.office_hours),
        services: (clinic.services_offered || []).map((item) => shown(item)).filter(Boolean),
        insurance: (clinic.insurance_accepted || []).map((item) => shown(item)).filter(Boolean),
        directions: shown(clinic.directions),
        bookingNote: shown(clinic.booking_note),
        about: shown(clinic.about),
      });
      const loadedProfile = profileFromUnknown(clinic.profile);
      if (!loadedProfile.emergency.instructions && clinic.emergency_instructions) {
        loadedProfile.emergency.instructions = shown(clinic.emergency_instructions);
      }
      setProfile(loadedProfile);
      setStep(Math.min(Math.max(loadedProfile.setupStep || 0, 0), WIZARD_STEPS.length - 1));
      setWeek(weekFromHoursText(shown(clinic.office_hours)));
      setHydrated(true);
    });
  }, [navigate]);

  useEffect(() => {
    if (!hydrated || !dirty || !clinicId) return;
    const timer = window.setTimeout(async () => {
      const failure = await persist(draftRef.current, urlRef.current, false);
      if (failure) {
        setError(failure);
        setSaved(false);
        return;
      }
      setError("");
      setSaved(true);
      setDirty(false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draft, url, dirty, hydrated, clinicId]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      if (!dirtyRef.current) return;
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor || anchor.target === "_blank") return;
      const href = anchor.getAttribute("href") || "";
      if (!href.startsWith("/") || href.startsWith("//")) return;
      event.preventDefault();
      event.stopPropagation();
      void (async () => {
        const failure = await persist(draftRef.current, urlRef.current, false);
        if (failure && !window.confirm("These details could not be saved. Leave anyway?")) return;
        dirtyRef.current = false;
        window.removeEventListener("beforeunload", onBeforeUnload);
        window.location.href = anchor.href;
      })();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  function changeDraft(next: Draft) {
    setDraft(next);
    setDirty(true);
    setSaved(false);
  }

  async function scrape(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ draft: Draft & { email?: string; textPhone?: string; bookingUrl?: string; findings?: { field: string; label: string; value: string; snippet: string; url: string; confidence: number }[] } }>("/api/onboarding/scrape", { url });
      const fields = ["name", "phone", "address", "hours", "directions", "bookingNote", "about"] as const;
      const labels: Record<string, string> = { name: "Practice name", phone: "Phone", address: "Address", hours: "Hours", directions: "Directions", bookingNote: "Booking", about: "About" };
      const next: Draft = { ...draft, services: draft.services.length ? draft.services : result.draft.services, insurance: draft.insurance.length ? draft.insurance : result.draft.insurance };
      const nextDiffs: { field: keyof Draft; label: string; current: string; incoming: string }[] = [];
      for (const field of fields) {
        const current = String(draft[field] || "");
        const incoming = String(result.draft[field] || "");
        if (!incoming.trim()) continue;
        if (!current.trim()) next[field] = incoming as never;
        else if (current.trim() !== incoming.trim()) nextDiffs.push({ field, label: labels[field], current, incoming });
      }
      setDiffs(nextDiffs);
      setFindings(result.draft.findings || []);
      if (!draft.hours.trim()) setWeek(weekFromHoursText(next.hours));
      setProfile((current) => ({
        ...current,
        contact: {
          textPhone: current.contact.textPhone || result.draft.textPhone || "",
          email: current.contact.email || result.draft.email || "",
        },
        booking: { ...current.booking, url: current.booking.url || result.draft.bookingUrl || "" },
      }));
      setDraft(next);
      const failure = await persist(next, url, false);
      setFound({
        name: Boolean(next.name.trim()),
        phone: Boolean(next.phone.trim()),
        address: Boolean(next.address.trim()),
        hours: Boolean(next.hours.trim()),
        services: next.services.length > 0,
      });
      if (failure) {
        setDirty(true);
        setSaved(false);
        setError(failure);
        return;
      }
      setDirty(false);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that site.");
    } finally {
      setBusy(false);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    if (officeIssues(draft).length > 0) {
      setBusy(false);
      setError(issueSummary(officeIssues(draft).length));
      return;
    }
    const failure = await persist(draft, url, true);
    setBusy(false);
    if (failure) {
      setSaved(false);
      setDirty(true);
      setError(failure);
      return;
    }
    setSaved(true);
    setDirty(false);
    navigate("/dashboard");
  }

  const active = status === "trialing" || status === "active";
  const issues = officeIssues(draft);

  function takeDiff(diff: { field: keyof Draft; incoming: string }) {
    changeDraft({ ...draftRef.current, [diff.field]: diff.incoming });
    if (diff.field === "hours") setWeek(weekFromHoursText(diff.incoming));
    setDiffs((current) => current.filter((item) => item.field !== diff.field));
  }

  useEffect(() => {
    if (!hydrated || requestedStep == null) return;
    setStep(requestedStep);
  }, [hydrated, requestedStep]);

  useEffect(() => {
    if (!hydrated || !focusId) return;
    if (requestedStep != null && step !== requestedStep) return;
    const node = document.getElementById(focusId);
    if (!node) return;
    document.querySelectorAll(".coverage-focus").forEach((item) => item.classList.remove("coverage-focus"));
    node.classList.add("coverage-focus");
    node.scrollIntoView({ block: "center" });
    const control = node.matches("input, textarea, select, button") ? node : node.querySelector("input, textarea, select, button");
    if (control instanceof HTMLElement) control.focus({ preventScroll: true });
  }, [hydrated, step, focusId, requestedStep]);

  function moveStep(next: number) {
    const bounded = Math.min(Math.max(next, 0), WIZARD_STEPS.length - 1);
    setStep(bounded);
    setProfile((current) => ({ ...current, setupStep: bounded }));
    setDirty(true);
    setSaved(false);
  }

  async function saveDraft() {
    setBusy(true);
    setError("");
    const failure = await persist(draft, url, false);
    setBusy(false);
    if (failure) {
      setSaved(false);
      setDirty(true);
      setError(failure);
      return;
    }
    setSaved(true);
    setDirty(false);
  }

  return (
    <AppShell reserveBottom>
      <h1 className="text-3xl font-light tracking-tight">Teach DGTL about your office</h1>
      <p className="mt-3 text-muted-foreground leading-relaxed">
        Paste your website. We'll read the public page and fill in hours, services, location, phone, and insurance. Correct anything that's wrong before patients see it.
      </p>
      {!active && (
        <p className="mt-4 rounded-xl border border-border bg-secondary px-4 py-3 text-sm">
          Checkout isn't finished yet, so the chat widget stays off. <Link to="/dashboard" className="text-primary">Return to the dashboard</Link> to start the trial.
        </p>
      )}
      <div className="mt-4">
        <CoverageMeter input={{ ...draft, profile }} />
      </div>
      <div className="dgtl-wizard-nav mt-4 flex flex-wrap gap-1 text-sm">
        {WIZARD_STEPS.map((label, index) => (
          <button key={label} type="button" aria-current={step === index ? "step" : undefined} onClick={() => moveStep(index)} className={step === index ? "font-medium text-foreground" : "text-muted-foreground"}>
            {index + 1}. {label}
          </button>
        ))}
      </div>
      <form onSubmit={scrape} className={`mt-6 flex gap-2 ${step === 0 ? "" : "hidden"}`}>
        <div className="min-w-0 flex-1">
          <CountedInput
            type="url"
            required
            maxLength={FIELD_LIMITS.website}
            placeholder="https://your-office.com"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setDirty(true);
              setSaved(false);
            }}
          />
        </div>
        <Button type="submit" disabled={busy || !clinicId}>Read site</Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        No website yet? Try the sample office: <a className="text-primary" href="/sample-practice.html" target="_blank" rel="noreferrer">{window.location.origin}/sample-practice.html</a>
      </p>
      {issues.length > 0 && (
        <p className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
          {issueSummary(issues.length)}
        </p>
      )}
      {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
      {findings.length > 0 && (
        <div className="mt-4 space-y-2 rounded-xl border border-border p-4">
          <h2 className="text-lg font-medium">Confirm what we found</h2>
          {findings.map((finding) => (
            <p key={finding.field} className="text-sm">
              <span className="font-medium">{finding.label}</span> · {Math.round(finding.confidence * 100)}% confidence
              <br /><span className="whitespace-pre-wrap break-words">{finding.value}</span>
              {finding.snippet && <span className="block text-muted-foreground">From the page: {finding.snippet}</span>}
            </p>
          ))}
        </div>
      )}
      {diffs.length > 0 && (
        <div className="mt-4 space-y-3">
          {diffs.map((diff) => (
            <div key={diff.field} className="rounded-xl border border-border p-3 text-sm">
              <p className="font-medium">{diff.label} changed on the site</p>
              <p className="mt-1">Yours: {diff.current}</p>
              <p>Site: {diff.incoming}</p>
              <Button type="button" variant="outline" className="mt-2" onClick={() => takeDiff(diff)}>Use the site version</Button>
            </div>
          ))}
        </div>
      )}
      <form id="office-form" onSubmit={save} className="mt-8 space-y-4">
        <div className={step === 1 ? "space-y-4" : "hidden"}>
        <Text label="Practice name" maxLength={FIELD_LIMITS.name} required error={issueFor(issues, "name")} hint={found.name} value={draft.name} placeholder="Lakeside Dental" onChange={(name) => changeDraft({ ...draft, name })} />
        <Text label="Phone" maxLength={FIELD_LIMITS.phone} required error={issueFor(issues, "phone")} hint={found.phone} value={draft.phone} placeholder="(737) 315-3818" onChange={(phone) => changeDraft({ ...draft, phone })} />
        <Area label="Short about text" maxLength={FIELD_LIMITS.about} value={draft.about} placeholder="A short description of the practice" onChange={(about) => changeDraft({ ...draft, about })} />
        </div>
        <div className={step === 2 ? "space-y-4" : "hidden"}>
        <Text label="Address" maxLength={FIELD_LIMITS.address} required error={issueFor(issues, "address")} hint={found.address} value={draft.address} placeholder="Street, city, and ZIP" onChange={(address) => changeDraft({ ...draft, address })} />
        <Area label="Directions" maxLength={FIELD_LIMITS.directions} value={draft.directions} placeholder="How patients find the office" onChange={(directions) => changeDraft({ ...draft, directions })} />
        <OfficeSections profile={profile} part="location" onChange={(next) => { setProfile(next); setDirty(true); setSaved(false); }} />
        <HolidayEditor holidays={profile.holidays} onChange={(holidays) => { setProfile({ ...profile, holidays }); setDirty(true); setSaved(false); }} />
        </div>
        <div className={step === 3 ? "space-y-4" : "hidden"}>
        <Area label="Services, separated by commas" maxLength={FIELD_LIMITS.services} required error={issueFor(issues, "services")} hint={found.services} value={draft.services.join(", ")} placeholder="Cleanings, crowns, implants" onChange={(value) => changeDraft({ ...draft, services: splitList(value) })} />
        <ServiceChecklist choices={profile.serviceChoices} onChange={(serviceChoices) => { setProfile({ ...profile, serviceChoices }); setDirty(true); setSaved(false); }} />
        <OfficeSections profile={profile} part="patients" onChange={(next) => { setProfile(next); setDirty(true); setSaved(false); }} />
        </div>
        <div className={step === 4 ? "space-y-4" : "hidden"}>
        <Area label="Insurance accepted, separated by commas" maxLength={FIELD_LIMITS.insurance} value={draft.insurance.join(", ")} placeholder="Delta Dental, Cigna" onChange={(value) => changeDraft({ ...draft, insurance: splitList(value) })} />
        <OfficeSections profile={profile} part="insurance" onChange={(next) => { setProfile(next); setDirty(true); setSaved(false); }} />
        </div>
        <div className={step === 5 ? "space-y-4" : "hidden"}>
        <Area label="How patients should book" maxLength={FIELD_LIMITS.booking} value={draft.bookingNote} placeholder="Call the office to schedule" onChange={(bookingNote) => changeDraft({ ...draft, bookingNote })} />
        <OfficeSections profile={profile} part="booking" onChange={(next) => { setProfile(next); setDirty(true); setSaved(false); }} />
        </div>
        <div className={step === 6 ? "space-y-4" : "hidden"}>
        <OfficeSections profile={profile} part="people" onChange={(next) => { setProfile(next); setDirty(true); setSaved(false); }} />
        <OfficeSections profile={profile} part="leads" onChange={(next) => { setProfile(next); setDirty(true); setSaved(false); }} />
        </div>
        <div className={step === 7 ? "" : "hidden"}>
          <p className="text-sm text-muted-foreground">Review the meter above. Save and continue turns the chat on once the required fields are filled.</p>
        </div>
        <div className={step === 2 ? "" : "hidden"}>
          <HoursGrid week={week} onChange={(nextWeek) => { setWeek(nextWeek); changeDraft({ ...draft, hours: hoursTextFromWeek(nextWeek) }); }} />
          {issueFor(issues, "hours") && <p className="text-sm text-destructive">{issueFor(issues, "hours")}</p>}
          {!issueFor(issues, "hours") && found.hours && <p className="text-xs text-muted-foreground">Found on your site — please check</p>}
        </div>
      </form>
      <div className="dgtl-actionbar fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <p className={`text-sm ${error ? "text-destructive" : "text-muted-foreground"}`} role="status">
            {error || (saved ? "Saved" : dirty ? "Saving…" : "Review the details, then save.")}
            {saved && !dirty && !error && <> <Link to="/dashboard" className="font-medium text-primary">Back to dashboard</Link></>}
          </p>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => moveStep(step - 1)} disabled={busy || step === 0}>Back</Button>
            <Button type="button" variant="outline" onClick={saveDraft} disabled={busy || !clinicId}>Save draft</Button>
            {step < WIZARD_STEPS.length - 1 ? (
              <Button type="button" onClick={() => moveStep(step + 1)} disabled={busy || !clinicId}>Next</Button>
            ) : (
              <Button type="submit" form="office-form" disabled={busy || !clinicId || issues.length > 0}>{busy ? "Saving…" : "Save and continue"}</Button>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function wizardStep(value: string | null): number | null {
  if (value == null || value === "") return null;
  const index = Number(value);
  if (!Number.isInteger(index) || index < 0 || index >= WIZARD_STEPS.length) return null;
  return index;
}

function HolidayEditor({ holidays, onChange }: { holidays: OfficeProfile["holidays"]; onChange: (next: OfficeProfile["holidays"]) => void }) {
  return (
    <div id="holiday-closures" className="space-y-2">
      <p className="text-sm font-medium">Holiday closures and special hours</p>
      {holidays.map((holiday, index) => (
        <div key={`${holiday.start}-${index}`} className="grid gap-2 sm:grid-cols-4">
          <CountedInput aria-label="Holiday name" maxLength={FIELD_LIMITS.holiday} value={holiday.label} placeholder="Christmas" onChange={(event) => onChange(holidays.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item))} />
          <Input aria-label="Starts" type="date" value={holiday.start} onChange={(event) => onChange(holidays.map((item, itemIndex) => itemIndex === index ? { ...item, start: event.target.value } : item))} />
          <Input aria-label="Ends" type="date" value={holiday.end} onChange={(event) => onChange(holidays.map((item, itemIndex) => itemIndex === index ? { ...item, end: event.target.value } : item))} />
          <CountedInput aria-label="Note" maxLength={FIELD_LIMITS.holiday} value={holiday.note} placeholder="Closed" onChange={(event) => onChange(holidays.map((item, itemIndex) => itemIndex === index ? { ...item, note: event.target.value } : item))} />
        </div>
      ))}
      <Button type="button" variant="outline" onClick={() => onChange([...holidays, { label: "", start: "", end: "", note: "Closed" }])}>Add a closure</Button>
    </div>
  );
}

function splitList(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function Text({ label, value, placeholder, onChange, maxLength, required = false, error = "", hint = false }: FieldProps) {
  const id = fieldSlug(label);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}{required && <span className="text-destructive"> *</span>}</Label>
      <CountedInput id={id} maxLength={maxLength} value={value} placeholder={placeholder} aria-invalid={Boolean(error)} className={error ? "border-destructive" : ""} onChange={(event) => onChange(event.target.value)} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!error && hint && <p className="text-xs text-muted-foreground">Found on your site — please check</p>}
    </div>
  );
}

function Area({ label, value, placeholder, onChange, maxLength, required = false, error = "", hint = false }: FieldProps) {
  const id = fieldSlug(label);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}{required && <span className="text-destructive"> *</span>}</Label>
      <AutoGrowTextarea id={id} maxLength={maxLength} value={value} placeholder={placeholder} aria-invalid={Boolean(error)} className={error ? "border-destructive" : ""} onChange={(event) => onChange(event.target.value)} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!error && hint && <p className="text-xs text-muted-foreground">Found on your site — please check</p>}
    </div>
  );
}

type FieldProps = {
  label: string;
  value: string;
  placeholder: string;
  maxLength: number;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
  hint?: boolean;
};

