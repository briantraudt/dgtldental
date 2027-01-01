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

import { createOnboardingSaveQueue, type Draft } from "@/lib/onboarding-save";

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
  const [servicesText, setServicesText] = useState("");
  const [insuranceText, setInsuranceText] = useState("");
  const [loadError, setLoadError] = useState("");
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
  const saveQueue = useRef(createOnboardingSaveQueue(
    async (id, update) => {
      const { error } = await practiceDb().from("clinics").update(update).eq("clinic_id", id);
      return error ? error.message || "Could not save. Try again." : null;
    },
    async (id) => {
      const { error } = await (supabase as unknown as {
        rpc: (fn: string, args: { p_clinic_id: string }) => Promise<{ error: { message: string } | null }>;
      }).rpc("set_practice_live", { p_clinic_id: id });
      return error ? error.message || "Could not turn the chat on." : null;
    },
  ));
  const revisionRef = useRef(0);
  draftRef.current = draft;
  urlRef.current = url;
  dirtyRef.current = dirty;
  clinicRef.current = clinicId;
  profileRef.current = profile;

  function persist(next: Draft, website: string, live: boolean, snapshotProfile = profileRef.current): Promise<string | null> {
    return saveQueue.current({ clinicId: clinicRef.current, draft: next, website, profile: snapshotProfile, live });
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        navigate("/login");
        return;
      }
      const { data: clinicData, error: clinicError } = await practiceDb()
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
      if (clinicError || !clinic) {
        setLoadError(clinicError ? "We couldn’t load your practice. Please retry." : "No practice is linked to this account. Contact us for help.");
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
      setServicesText((clinic.services_offered || []).map(shown).filter(Boolean).join(", "));
      setInsuranceText((clinic.insurance_accepted || []).map(shown).filter(Boolean).join(", "));
      const loadedProfile = profileFromUnknown(clinic.profile);
      if (!loadedProfile.emergency.instructions && clinic.emergency_instructions) {
        loadedProfile.emergency.instructions = shown(clinic.emergency_instructions);
      }
      setProfile(loadedProfile);
      setStep(Math.min(Math.max(loadedProfile.setupStep || 0, 0), WIZARD_STEPS.length - 1));
      setWeek(weekFromHoursText(shown(clinic.office_hours)));
      setHydrated(true);
    }).catch(() => setLoadError("We couldn’t load your practice. Please retry."));
  }, [navigate]);

  useEffect(() => {
    if (!hydrated || !dirty || !clinicId || busy) return;
    const timer = window.setTimeout(async () => {
      const revision = revisionRef.current;
      const failure = await persist(draftRef.current, urlRef.current, false);
      if (revision !== revisionRef.current) return;
      if (failure) {
        setError(failure);
        setSaved(false);
        return;
      }
      setError("");
      setSaved(true);
      dirtyRef.current = false;
      setDirty(false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draft, url, profile, dirty, hydrated, clinicId, busy]);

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
        const revision = revisionRef.current;
        const failure = await persist(draftRef.current, urlRef.current, false);
        if (revision !== revisionRef.current) return;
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

  function markDirty() {
    revisionRef.current += 1;
    dirtyRef.current = true;
    setDirty(true);
    setSaved(false);
  }

  function changeDraft(next: Draft) {
    draftRef.current = next;
    setDraft(next);
    markDirty();
  }

  function changeProfile(next: OfficeProfile) {
    profileRef.current = next;
    setProfile(next);
    markDirty();
  }

  async function scrape(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !hydrated) return;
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
      const current = profileRef.current;
      const importedProfile = {
        ...current,
        contact: {
          textPhone: current.contact.textPhone || result.draft.textPhone || "",
          email: current.contact.email || result.draft.email || "",
        },
        booking: { ...current.booking, url: current.booking.url || result.draft.bookingUrl || "" },
      };
      changeProfile(importedProfile);
      changeDraft(next);
      setServicesText(next.services.join(", "));
      setInsuranceText(next.insurance.join(", "));
      const revision = revisionRef.current;
      const failure = await persist(next, url, false, importedProfile);
      if (revision !== revisionRef.current) return;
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
      dirtyRef.current = false;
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
    if (busy || !hydrated || step !== WIZARD_STEPS.length - 1 || !active) return;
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
    dirtyRef.current = false;
    setDirty(false);
    navigate("/dashboard?tab=install");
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

  async function moveStep(next: number) {
    if (busy || !hydrated) return;
    const bounded = Math.min(Math.max(next, 0), WIZARD_STEPS.length - 1);
    const nextProfile = { ...profileRef.current, setupStep: bounded };
    setBusy(true);
    setError("");
    changeProfile(nextProfile);
    const revision = revisionRef.current;
    const failure = await persist(draftRef.current, urlRef.current, false, nextProfile);
    if (revision === revisionRef.current) {
      if (failure) { changeProfile({ ...nextProfile, setupStep: step }); setError(failure); }
      else {
        dirtyRef.current = false;
        setDirty(false);
        setSaved(true);
        setStep(bounded);
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    }
    setBusy(false);
  }

  async function saveDraft() {
    if (busy || !hydrated) return;
    setBusy(true);
    setError("");
    const revision = revisionRef.current;
    const failure = await persist(draftRef.current, urlRef.current, false);
    setBusy(false);
    if (revision !== revisionRef.current) return;
    if (failure) {
      setSaved(false);
      setDirty(true);
      setError(failure);
      return;
    }
    setSaved(true);
    dirtyRef.current = false;
    setDirty(false);
  }

  if (!hydrated) return <AppShell><h1>Set up your practice</h1>{loadError ? <><p className="mt-4 text-sm text-destructive" role="alert">{loadError}</p><div className="mt-5 flex flex-wrap gap-3"><Button onClick={() => window.location.reload()}>Try again</Button><a className="text-primary self-center" href="mailto:hello@dgtldental.com">Contact support</a></div></> : <p className="mt-4 text-muted-foreground" role="status">Loading your practice…</p>}</AppShell>;

  return (
    <AppShell>
      <div className="setup-heading">
        <p className="setup-progress-label">Step {step + 1} of {WIZARD_STEPS.length}</p>
        <progress className="setup-progress" value={step + 1} max={WIZARD_STEPS.length} aria-label="Practice setup progress" />
        <h1>{["Import your website", "Practice basics", "Location and hours", "Patients and services", "Insurance", "Booking", "Chat preferences", "Review and activate"][step]}</h1>
        <p className="mt-3 text-muted-foreground leading-relaxed">{["Import public information from your website, or enter it yourself.", "Confirm how patients can contact your practice.", "Add where and when patients can visit.", "Tell DGTL which patients and services your office supports.", "Help patients understand the insurance you accept.", "Set up the way patients request an appointment.", "Choose how your team receives requests.", "Confirm your information before your chat goes live."][step]}</p>
      </div>
      {!active && <p className="mt-4 text-sm text-muted-foreground" role="status">Complete checkout before going live. <Link to="/dashboard?checkout=resume" className="text-primary underline">Review billing</Link></p>}
      <label className="setup-step-select"><span>Jump to a step</span><select value={step} disabled={busy} onChange={(event) => void moveStep(Number(event.target.value))}>{WIZARD_STEPS.map((label, index) => <option key={label} value={index}>{index + 1}. {label}</option>)}</select></label>
      <form onSubmit={scrape} className={`setup-import mt-6 ${step === 0 ? "" : "hidden"}`}>
        <div className="min-w-0 flex-1">
          <CountedInput
            aria-label="Practice website"
            type="url"
            disabled={busy}
            required
            maxLength={FIELD_LIMITS.website}
            placeholder="https://your-office.com"
            value={url}
            onChange={(event) => {
              urlRef.current = event.target.value;
              setUrl(event.target.value);
              markDirty();
            }}
          />
        </div>
        <Button type="submit" disabled={busy || !clinicId}>{busy ? "Reading…" : "Import website"}</Button>
      </form>
      {step === 0 && <p className="mt-3 text-sm text-muted-foreground">No website? Continue to enter the details manually.</p>}
      {step === 7 && issues.length > 0 && (
        <div className="mt-5 rounded-lg border border-border p-4" role="alert"><p className="font-medium">{issueSummary(issues.length)}</p><ul className="mt-2 space-y-1 text-sm">{issues.map(issue => <li key={issue.field}><button className="text-primary underline" type="button" onClick={() => void moveStep(issue.field === "services" ? 3 : issue.field === "address" || issue.field === "hours" ? 2 : 1)}>{issue.message}</button></li>)}</ul></div>
      )}
      {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
      {step === 0 && findings.length > 0 && (
        <details className="mt-4 space-y-2 rounded-lg border border-border p-4">
          <summary className="cursor-pointer font-medium">Review imported information</summary>
          {findings.map((finding) => (
            <p key={finding.field} className="text-sm">
              <span className="font-medium">{finding.label}</span> · {Math.round(finding.confidence * 100)}% confidence
              <br /><span className="whitespace-pre-wrap break-words">{finding.value}</span>
              {finding.snippet && <span className="block text-muted-foreground">From the page: {finding.snippet}</span>}
            </p>
          ))}
        </details>
      )}
      {step === 0 && diffs.length > 0 && (
        <div className="mt-4 space-y-3">
          {diffs.map((diff) => (
            <div key={diff.field} className="rounded-xl border border-border p-3 text-sm">
              <p className="font-medium">{diff.label} changed on the site</p>
              <p className="mt-1">Yours: {diff.current}</p>
              <p>Site: {diff.incoming}</p>
              <Button type="button" variant="outline" className="mt-2" disabled={busy} onClick={() => takeDiff(diff)}>Use the site version</Button>
            </div>
          ))}
        </div>
      )}
      <form id="office-form" onSubmit={save} className="mt-6"><fieldset disabled={busy} className="space-y-4 min-w-0">
        <div className={step === 1 ? "space-y-4" : "hidden"}>
        <Text label="Practice name" maxLength={FIELD_LIMITS.name} required error={issueFor(issues, "name")} hint={found.name} value={draft.name} placeholder="Lakeside Dental" onChange={(name) => changeDraft({ ...draft, name })} />
        <Text label="Phone" maxLength={FIELD_LIMITS.phone} required error={issueFor(issues, "phone")} hint={found.phone} value={draft.phone} placeholder="(737) 315-3818" onChange={(phone) => changeDraft({ ...draft, phone })} />
        <Area label="Short about text" maxLength={FIELD_LIMITS.about} value={draft.about} placeholder="A short description of the practice" onChange={(about) => changeDraft({ ...draft, about })} />
        </div>
        <div className={step === 2 ? "space-y-4" : "hidden"}>
        <Text label="Address" maxLength={FIELD_LIMITS.address} required error={issueFor(issues, "address")} hint={found.address} value={draft.address} placeholder="Street, city, and ZIP" onChange={(address) => changeDraft({ ...draft, address })} />
        <Area label="Directions" maxLength={FIELD_LIMITS.directions} value={draft.directions} placeholder="How patients find the office" onChange={(directions) => changeDraft({ ...draft, directions })} />
        <OfficeSections profile={profile} part="location" onChange={changeProfile} />
        <HolidayEditor holidays={profile.holidays} onChange={(holidays) => changeProfile({ ...profile, holidays })} />
        </div>
        <div className={step === 3 ? "space-y-4" : "hidden"}>
        <Area label="Services, separated by commas" maxLength={FIELD_LIMITS.services} required error={issueFor(issues, "services")} hint={found.services} value={servicesText} placeholder="Cleanings, crowns, implants" onChange={(value) => { setServicesText(value); changeDraft({ ...draft, services: splitList(value) }); }} />
        <ServiceChecklist choices={profile.serviceChoices} onChange={(serviceChoices) => changeProfile({ ...profile, serviceChoices })} />
        <OfficeSections profile={profile} part="patients" onChange={changeProfile} />
        </div>
        <div className={step === 4 ? "space-y-4" : "hidden"}>
        <Area label="Insurance accepted, separated by commas" maxLength={FIELD_LIMITS.insurance} value={insuranceText} placeholder="Delta Dental, Cigna" onChange={(value) => { setInsuranceText(value); changeDraft({ ...draft, insurance: splitList(value) }); }} />
        <OfficeSections profile={profile} part="insurance" onChange={changeProfile} />
        </div>
        <div className={step === 5 ? "space-y-4" : "hidden"}>
        <Area label="How patients should book" maxLength={FIELD_LIMITS.booking} value={draft.bookingNote} placeholder="Call the office to schedule" onChange={(bookingNote) => changeDraft({ ...draft, bookingNote })} />
        <OfficeSections profile={profile} part="booking" onChange={changeProfile} />
        </div>
        <div className={step === 6 ? "space-y-4" : "hidden"}>
        <OfficeSections profile={profile} part="people" onChange={changeProfile} />
        <OfficeSections profile={profile} part="leads" onChange={changeProfile} />
        </div>
        <div className={step === 7 ? "" : "hidden"}>
          {step === 7 && <><CoverageMeter input={{ ...draft, profile }} /><p className="mt-4 text-sm text-muted-foreground">You can add more information later. After activation, we’ll show you how to test and install DGTL.</p></>}
        </div>
        <div className={step === 2 ? "" : "hidden"}>
          <HoursGrid week={week} onChange={(nextWeek) => { setWeek(nextWeek); changeDraft({ ...draft, hours: hoursTextFromWeek(nextWeek) }); }} />
          {issueFor(issues, "hours") && <p className="text-sm text-destructive">{issueFor(issues, "hours")}</p>}
          {!issueFor(issues, "hours") && found.hours && <p className="text-xs text-muted-foreground">Found on your site — please check</p>}
        </div>
      </fieldset></form>
      <div className="setup-actions">
        <div className="setup-buttons">
          {step > 0 && <Button type="button" variant="outline" onClick={() => moveStep(step - 1)} disabled={busy}>Back</Button>}
          {step < WIZARD_STEPS.length - 1 ? (
            <Button type="button" onClick={() => moveStep(step + 1)} disabled={busy}>{step === 0 ? "Continue" : "Next"}</Button>
          ) : (
            <Button type="submit" form="office-form" disabled={busy || !active || issues.length > 0}>{busy ? "Saving…" : "Activate and continue"}</Button>
          )}
        </div>
        <div className="setup-save"><button type="button" className="text-sm text-primary underline" onClick={saveDraft} disabled={busy}>Save draft</button><span role="status" className="text-sm text-muted-foreground">{saved && !dirty && !error ? "Saved" : ""}</span></div>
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

