export type OfficeProfile = {
  newPatients: { accepting: string; bring: string; firstVisit: string };
  ages: { seeKids: string; minAge: string };
  insurance: { stance: string; medicaid: string };
  payment: { methods: string; financing: string; membership: string };
  booking: { method: string; url: string; cancelWindow: string; cancelNote: string };
  emergency: { sameDay: string; instructions: string };
  providers: { name: string; credentials: string; bio: string; photoUrl: string };
  languages: { spoken: string };
  contact: { textPhone: string; email: string };
  widget: { allowedDomains: string };
  leads: { emails: string };
  location: { parking: string; accessibility: string };
  services: { sedation: string };
  holidays: { label: string; start: string; end: string; note: string }[];
  serviceChoices: Record<string, "offered" | "referred" | "no" | "">;
  setupStep: number;
  nudges: { unsubscribed: boolean };
};

export const emptyProfile = (): OfficeProfile => ({
  newPatients: { accepting: "", bring: "", firstVisit: "" },
  ages: { seeKids: "", minAge: "" },
  insurance: { stance: "", medicaid: "" },
  payment: { methods: "", financing: "", membership: "" },
  booking: { method: "", url: "", cancelWindow: "", cancelNote: "" },
  emergency: { sameDay: "", instructions: "" },
  providers: { name: "", credentials: "", bio: "", photoUrl: "" },
  languages: { spoken: "" },
  contact: { textPhone: "", email: "" },
  widget: { allowedDomains: "" },
  leads: { emails: "" },
  location: { parking: "", accessibility: "" },
  services: { sedation: "" },
  holidays: [],
  serviceChoices: {},
  setupStep: 0,
  nudges: { unsubscribed: false },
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
    holidays: Array.isArray(source.holidays) ? source.holidays : [],
    serviceChoices: { ...base.serviceChoices, ...(source.serviceChoices || {}) },
    setupStep: typeof source.setupStep === "number" ? source.setupStep : 0,
    nudges: { ...base.nudges, ...(source.nudges || {}) },
  };
}
