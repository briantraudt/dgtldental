import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { api } from "@/lib/api";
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

export default function Onboarding() {
  const navigate = useNavigate();
  const [clinicId, setClinicId] = useState("");
  const [status, setStatus] = useState("");
  const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<Draft>(empty);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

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
      } | null;
      if (!clinic) {
        navigate("/signup");
        return;
      }
      setClinicId(clinic.clinic_id);
      setStatus(clinic.subscription_status || "");
      setUrl(clinic.website_url || "");
      setDraft({
        name: clinic.name || "",
        phone: clinic.phone?.startsWith("Pending") ? "" : clinic.phone || "",
        address: clinic.address?.startsWith("Pending") ? "" : clinic.address || "",
        hours: clinic.office_hours?.startsWith("Pending") ? "" : clinic.office_hours || "",
        services: clinic.services_offered || [],
        insurance: clinic.insurance_accepted || [],
        directions: clinic.directions || "",
        bookingNote: clinic.booking_note || "",
        about: clinic.about || "",
      });
    });
  }, [navigate]);

  async function scrape(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ draft: Draft }>("/api/onboarding/scrape", { url });
      setDraft((current) => ({
        ...current,
        ...result.draft,
        name: result.draft.name || current.name,
        phone: result.draft.phone || current.phone,
      }));
      setSaved(false);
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
    const { error: updateError } = await practiceDb()
      .from("clinics")
      .update({
        name: draft.name,
        phone: draft.phone,
        address: draft.address,
        office_hours: draft.hours,
        services_offered: draft.services,
        insurance_accepted: draft.insurance,
        directions: draft.directions,
        booking_note: draft.bookingNote,
        about: draft.about,
        website_url: url,
        onboarding_complete: true,
        updated_at: new Date().toISOString(),
      })
      .eq("clinic_id", clinicId);
    setBusy(false);
    if (updateError) {
      setSaved(false);
      setError(updateError.message || "Could not save. Try again.");
      return;
    }
    setSaved(true);
  }

  const active = status === "trialing" || status === "active";

  return (
    <AppShell>
      <h1 className="text-3xl font-light tracking-tight">Teach DGTL about your office</h1>
      <p className="mt-3 text-muted-foreground leading-relaxed">
        Paste your website. We'll read the public page and fill in hours, services, location, phone, and insurance. Correct anything that's wrong before patients see it.
      </p>
      {!active && (
        <p className="mt-4 rounded-xl border border-border bg-secondary px-4 py-3 text-sm">
          Checkout isn't finished yet, so the chat widget stays off. <Link to="/dashboard" className="text-primary">Return to the dashboard</Link> to start the trial.
        </p>
      )}
      <form onSubmit={scrape} className="mt-6 flex gap-2">
        <Input
          type="url"
          required
          placeholder="https://your-office.com"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
        <Button type="submit" disabled={busy}>Read site</Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        No website yet? Try the sample office: <a className="text-primary" href="/sample-practice.html" target="_blank" rel="noreferrer">{window.location.origin}/sample-practice.html</a>
      </p>
      {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
      <form id="office-form" onSubmit={save} className="mt-8 space-y-4 pb-28">
        <Text label="Practice name" value={draft.name} onChange={(name) => { setSaved(false); setDraft({ ...draft, name }); }} />
        <Text label="Phone" value={draft.phone} onChange={(phone) => { setSaved(false); setDraft({ ...draft, phone }); }} />
        <Text label="Address" value={draft.address} onChange={(address) => { setSaved(false); setDraft({ ...draft, address }); }} />
        <Area label="Hours" value={draft.hours} onChange={(hours) => { setSaved(false); setDraft({ ...draft, hours }); }} />
        <Area label="Services, separated by commas" value={draft.services.join(", ")} onChange={(value) => { setSaved(false); setDraft({ ...draft, services: splitList(value) }); }} />
        <Area label="Insurance accepted, separated by commas" value={draft.insurance.join(", ")} onChange={(value) => { setSaved(false); setDraft({ ...draft, insurance: splitList(value) }); }} />
        <Area label="Directions" value={draft.directions} onChange={(directions) => { setSaved(false); setDraft({ ...draft, directions }); }} />
        <Area label="How patients should book" value={draft.bookingNote} onChange={(bookingNote) => { setSaved(false); setDraft({ ...draft, bookingNote }); }} />
        <Area label="Short about text" value={draft.about} onChange={(about) => { setSaved(false); setDraft({ ...draft, about }); }} />
      </form>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <p className={`text-sm ${error ? "text-destructive" : "text-muted-foreground"}`} role="status">
            {error || (saved ? "Saved" : "Review the details, then save.")}
          </p>
          <div className="flex items-center gap-3">
            {saved && <Link to="/dashboard" className="text-sm text-primary">Dashboard</Link>}
            <Button type="submit" form="office-form" disabled={busy || !clinicId}>{busy ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function splitList(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function Text({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = label.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} required={label === "Practice name"} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function Area({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = label.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
