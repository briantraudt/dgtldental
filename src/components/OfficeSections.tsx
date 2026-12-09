import { Label } from "@/components/ui/label";
import { AutoGrowTextarea, CountedInput } from "@/components/TextFields";
import { FIELD_LIMITS } from "../../server/field-limits.ts";
import { fieldSlug } from "@/lib/office-fields";
import type { OfficeProfile } from "@/lib/office-profile";

export function OfficeSections({
  profile,
  onChange,
  part = "all",
}: {
  profile: OfficeProfile;
  onChange: (next: OfficeProfile) => void;
  part?: "all" | "patients" | "insurance" | "booking" | "people" | "leads" | "location";
}) {
  function set<K extends "newPatients" | "ages" | "insurance" | "payment" | "booking" | "emergency" | "providers" | "languages" | "contact" | "widget" | "leads" | "location" | "services">(
    section: K,
    patch: Partial<OfficeProfile[K]>,
  ) {
    onChange({ ...profile, [section]: { ...profile[section], ...patch } });
  }

  const show = (name: typeof part) => part === "all" || part === name;
  return (
    <div className="space-y-6">
      {show("patients") && <Section title="New patients and ages">
        <Select label="Accepting new patients" value={profile.newPatients.accepting} onChange={(accepting) => set("newPatients", { accepting })} options={["", "Yes", "Yes, limited", "Waitlist", "No"]} />
        <Field label="What to bring" maxLength={FIELD_LIMITS.shortText} value={profile.newPatients.bring} onChange={(bring) => set("newPatients", { bring })} />
        <Field label="First visit" maxLength={FIELD_LIMITS.shortText} value={profile.newPatients.firstVisit} onChange={(firstVisit) => set("newPatients", { firstVisit })} />
        <Select label="Do you treat children?" value={profile.ages.seeKids} onChange={(seeKids) => set("ages", { seeKids })} options={["", "Yes", "No"]} />
        <Field label="Youngest age" maxLength={FIELD_LIMITS.age} value={profile.ages.minAge} onChange={(minAge) => set("ages", { minAge })} />
      </Section>}
      {show("insurance") && <Section title="Insurance">
        <Select label="Insurance stance" value={profile.insurance.stance} onChange={(stance) => set("insurance", { stance })} options={["", "In-network with the plans listed", "Out-of-network, we file claims", "Some in-network, some out-of-network", "Fee-for-service only"]} />
        <Select label="Medicaid" value={profile.insurance.medicaid} onChange={(medicaid) => set("insurance", { medicaid })} options={["", "Yes", "No", "Some providers"]} />
      </Section>}
      {show("insurance") && <Section title="Payment and financing">
        <Field label="Payment methods" maxLength={FIELD_LIMITS.shortText} value={profile.payment.methods} onChange={(methods) => set("payment", { methods })} />
        <Field label="Financing" maxLength={FIELD_LIMITS.shortText} value={profile.payment.financing} onChange={(financing) => set("payment", { financing })} />
        <Field label="Membership plan" maxLength={FIELD_LIMITS.shortText} value={profile.payment.membership} onChange={(membership) => set("payment", { membership })} />
      </Section>}
      {show("booking") && <Section title="Booking and cancellation">
        <Field label="How patients book" maxLength={FIELD_LIMITS.shortText} value={profile.booking.method} onChange={(method) => set("booking", { method })} />
        <Field label="Online booking link" maxLength={FIELD_LIMITS.url} value={profile.booking.url} onChange={(url) => set("booking", { url })} />
        <Select label="Cancellation notice" value={profile.booking.cancelWindow} onChange={(cancelWindow) => set("booking", { cancelWindow })} options={["", "None", "24 hours", "48 hours", "Other"]} />
        <Area label="Cancellation note" maxLength={FIELD_LIMITS.note} value={profile.booking.cancelNote} onChange={(cancelNote) => set("booking", { cancelNote })} />
      </Section>}
      {show("booking") && <Section title="Emergencies">
        <Select label="Same-day emergencies" value={profile.emergency.sameDay} onChange={(sameDay) => set("emergency", { sameDay })} options={["", "Yes, call us", "Call to check", "No, we will direct you", "Go to the ER"]} />
        <Area label="What to tell an urgent caller" maxLength={FIELD_LIMITS.emergency} value={profile.emergency.instructions} onChange={(instructions) => set("emergency", { instructions })} />
      </Section>}
      {show("location") && <Section title="Parking and accessibility">
        <Field label="Parking" maxLength={FIELD_LIMITS.shortText} value={profile.location.parking} onChange={(parking) => set("location", { parking })} />
        <Field label="Accessibility" maxLength={FIELD_LIMITS.shortText} value={profile.location.accessibility} onChange={(accessibility) => set("location", { accessibility })} />
      </Section>}
      {show("people") && <Section title="Providers, languages, and the office">
        <Field label="Dentist name" maxLength={FIELD_LIMITS.name} value={profile.providers.name} onChange={(name) => set("providers", { name })} />
        <Field label="Credentials" maxLength={FIELD_LIMITS.credentials} value={profile.providers.credentials} onChange={(credentials) => set("providers", { credentials })} />
        <Area label="Dentist bio" maxLength={FIELD_LIMITS.bio} value={profile.providers.bio} onChange={(bio) => set("providers", { bio })} />
        <Field label="Photo URL" maxLength={FIELD_LIMITS.url} value={profile.providers.photoUrl} onChange={(photoUrl) => set("providers", { photoUrl })} />
        <Field label="Languages spoken" maxLength={FIELD_LIMITS.languages} value={profile.languages.spoken} onChange={(spoken) => set("languages", { spoken })} />
        <Field label="Text number" maxLength={FIELD_LIMITS.phone} value={profile.contact.textPhone} onChange={(textPhone) => set("contact", { textPhone })} />
        <Field label="Public email" maxLength={FIELD_LIMITS.email} value={profile.contact.email} onChange={(email) => set("contact", { email })} />
        <Field label="Sedation or comfort options" maxLength={FIELD_LIMITS.shortText} value={profile.services.sedation} onChange={(sedation) => set("services", { sedation })} />
      </Section>}
      {show("leads") && <Section title="Chat and leads">
        <Field label="Lead emails, comma separated" maxLength={FIELD_LIMITS.website} value={profile.leads.emails} onChange={(emails) => set("leads", { emails })} />
        <Field label="Websites allowed to show the chat" maxLength={FIELD_LIMITS.website} value={profile.widget.allowedDomains} onChange={(allowedDomains) => set("widget", { allowedDomains })} />
      </Section>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, value, onChange, maxLength }: { label: string; value: string; maxLength: number; onChange: (value: string) => void }) {
  const id = fieldSlug(label);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <CountedInput id={id} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function Area({ label, value, onChange, maxLength }: { label: string; value: string; maxLength: number; onChange: (value: string) => void }) {
  const id = fieldSlug(label);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <AutoGrowTextarea id={id} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) {
  const id = fieldSlug(label);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select id={id} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option || "blank"} value={option}>{option || "Choose"}</option>)}
      </select>
    </div>
  );
}
