export type OfficeProfile = {
  newPatients: { accepting: string; bring: string; firstVisit: string };
  ages: { seeKids: string; minAge: string };
  insurance: { stance: string; medicaid: string };
  payment: { methods: string; financing: string; membership: string };
  booking: { method: string; url: string; cancelWindow: string; cancelNote: string };
  emergency: { sameDay: string; instructions: string };
  providers: { name: string; credentials: string };
  languages: { spoken: string };
  contact: { textPhone: string; email: string };
  widget: { allowedDomains: string };
  leads: { emails: string };
  location: { parking: string; accessibility: string };
  services: { sedation: string };
};

export const emptyProfile = (): OfficeProfile => ({
  newPatients: { accepting: "", bring: "", firstVisit: "" },
  ages: { seeKids: "", minAge: "" },
  insurance: { stance: "", medicaid: "" },
  payment: { methods: "", financing: "", membership: "" },
  booking: { method: "", url: "", cancelWindow: "", cancelNote: "" },
  emergency: { sameDay: "", instructions: "" },
  providers: { name: "", credentials: "" },
  languages: { spoken: "" },
  contact: { textPhone: "", email: "" },
  widget: { allowedDomains: "" },
  leads: { emails: "" },
  location: { parking: "", accessibility: "" },
  services: { sedation: "" },
});

export function profileFromUnknown(value: unknown): OfficeProfile {
  const base = emptyProfile();
  if (!value || typeof value !== "object") return base;
  const source = value as Partial<OfficeProfile>;
  return {
    newPatients: { ...base.newPatients, ...(source.newPatients || {}) },
    ages: { ...base.ages, ...(source.ages || {}) },
    insurance: { ...base.insurance, ...(source.insurance || {}) },
    payment: { ...base.payment, ...(source.payment || {}) },
    booking: { ...base.booking, ...(source.booking || {}) },
    emergency: { ...base.emergency, ...(source.emergency || {}) },
    providers: { ...base.providers, ...(source.providers || {}) },
    languages: { ...base.languages, ...(source.languages || {}) },
    contact: { ...base.contact, ...(source.contact || {}) },
    widget: { ...base.widget, ...(source.widget || {}) },
    leads: { ...base.leads, ...(source.leads || {}) },
    location: { ...base.location, ...(source.location || {}) },
    services: { ...base.services, ...(source.services || {}) },
  };
}
