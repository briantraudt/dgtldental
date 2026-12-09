import type { OfficeProfile } from "./office-profile";

export const WIZARD_STEPS = ["Website", "Basics", "Location", "Patients", "Insurance", "Booking", "Chat", "Review"] as const;

export type CoverageInput = {
  name: string;
  phone: string;
  address: string;
  hours: string;
  services: string[];
  insurance: string[];
  directions: string;
  bookingNote: string;
  about: string;
  profile: OfficeProfile;
};

export type CoverageItem = { id: string; label: string; ready: boolean };

const filled = (value: string | undefined) => Boolean(value && value.trim());

export function coverageItems(input: CoverageInput): CoverageItem[] {
  const profile = input.profile;
  const checks: { id: string; label: string; ready: boolean }[] = [
    { id: "greeting", label: "Greeting", ready: filled(input.name) },
    { id: "phone", label: "Phone number", ready: filled(input.phone) },
    { id: "address", label: "Address", ready: filled(input.address) },
    { id: "directions", label: "Directions", ready: filled(input.directions) },
    { id: "parking", label: "Parking", ready: filled(profile.location.parking) },
    { id: "accessibility", label: "Accessibility", ready: filled(profile.location.accessibility) },
    { id: "hours", label: "Weekly hours", ready: filled(input.hours) },
    { id: "open_day", label: "A specific day", ready: filled(input.hours) },
    { id: "open_now", label: "Open right now", ready: filled(input.hours) },
    { id: "holiday", label: "Holiday closures", ready: (profile.holidays || []).some((item) => filled(item.label) && filled(item.start)) },
    { id: "new_patients", label: "New patients", ready: filled(profile.newPatients.accepting) },
    { id: "first_visit", label: "First visit", ready: filled(profile.newPatients.firstVisit) },
    { id: "bring", label: "What to bring", ready: filled(profile.newPatients.bring) },
    { id: "kids", label: "Children", ready: filled(profile.ages.seeKids) },
    { id: "provider", label: "Dentist", ready: filled(profile.providers.name) },
    { id: "provider_bio", label: "Dentist bio", ready: filled(profile.providers.bio) },
    { id: "languages", label: "Languages", ready: filled(profile.languages.spoken) },
    { id: "services", label: "Services", ready: input.services.length > 0 || Object.values(profile.serviceChoices || {}).some(Boolean) },
    { id: "service_named", label: "A named service", ready: input.services.length > 0 || Object.values(profile.serviceChoices || {}).some((state) => state === "offered" || state === "referred" || state === "no") },
    { id: "sedation", label: "Sedation", ready: filled(profile.services.sedation) },
    { id: "insurance", label: "Insurance list", ready: input.insurance.length > 0 },
    { id: "insurance_stance", label: "Insurance stance", ready: filled(profile.insurance.stance) },
    { id: "medicaid", label: "Medicaid", ready: filled(profile.insurance.medicaid) },
    { id: "financing", label: "Financing", ready: filled(profile.payment.financing) },
    { id: "membership", label: "Membership plan", ready: filled(profile.payment.membership) },
    { id: "payment", label: "Payment methods", ready: filled(profile.payment.methods) },
    { id: "price", label: "Prices", ready: true },
    { id: "booking", label: "How to book", ready: filled(input.bookingNote) || filled(profile.booking.method) || filled(profile.booking.url) },
    { id: "cancel", label: "Cancellation", ready: filled(profile.booking.cancelWindow) || filled(profile.booking.cancelNote) },
    { id: "emergency", label: "Dental emergency", ready: filled(profile.emergency.instructions) || filled(profile.emergency.sameDay) },
    { id: "safety", label: "Call 911 line", ready: true },
    { id: "text", label: "Text number", ready: filled(profile.contact.textPhone) },
    { id: "email", label: "Public email", ready: filled(profile.contact.email) },
    { id: "about", label: "About the office", ready: filled(input.about) },
    { id: "advice", label: "Not dental advice", ready: true },
  ];
  return checks;
}

export function coverageScore(input: CoverageInput): { ready: number; total: number } {
  const items = coverageItems(input);
  return { ready: items.filter((item) => item.ready).length, total: items.length };
}

type Placement = { id: string; step: number | null; fieldId: string };

const PLACEMENTS: Placement[] = [
  { id: "greeting", step: 1, fieldId: "practice-name" },
  { id: "phone", step: 1, fieldId: "phone" },
  { id: "about", step: 1, fieldId: "short-about-text" },
  { id: "address", step: 2, fieldId: "address" },
  { id: "directions", step: 2, fieldId: "directions" },
  { id: "parking", step: 2, fieldId: "parking" },
  { id: "accessibility", step: 2, fieldId: "accessibility" },
  { id: "hours", step: 2, fieldId: "weekly-hours" },
  { id: "open_day", step: 2, fieldId: "weekly-hours" },
  { id: "open_now", step: 2, fieldId: "weekly-hours" },
  { id: "holiday", step: 2, fieldId: "holiday-closures" },
  { id: "services", step: 3, fieldId: "services-separated-by-commas" },
  { id: "service_named", step: 3, fieldId: "service-checklist" },
  { id: "new_patients", step: 3, fieldId: "accepting-new-patients" },
  { id: "first_visit", step: 3, fieldId: "first-visit" },
  { id: "bring", step: 3, fieldId: "what-to-bring" },
  { id: "kids", step: 3, fieldId: "do-you-treat-children" },
  { id: "insurance", step: 4, fieldId: "insurance-accepted-separated-by-commas" },
  { id: "insurance_stance", step: 4, fieldId: "insurance-stance" },
  { id: "medicaid", step: 4, fieldId: "medicaid" },
  { id: "financing", step: 4, fieldId: "financing" },
  { id: "membership", step: 4, fieldId: "membership-plan" },
  { id: "payment", step: 4, fieldId: "payment-methods" },
  { id: "booking", step: 5, fieldId: "how-patients-should-book" },
  { id: "cancel", step: 5, fieldId: "cancellation-notice" },
  { id: "emergency", step: 5, fieldId: "what-to-tell-an-urgent-caller" },
  { id: "sedation", step: 6, fieldId: "sedation-or-comfort-options" },
  { id: "provider", step: 6, fieldId: "dentist-name" },
  { id: "provider_bio", step: 6, fieldId: "dentist-bio" },
  { id: "languages", step: 6, fieldId: "languages-spoken" },
  { id: "text", step: 6, fieldId: "text-number" },
  { id: "email", step: 6, fieldId: "public-email" },
  { id: "price", step: null, fieldId: "" },
  { id: "safety", step: null, fieldId: "" },
  { id: "advice", step: null, fieldId: "" },
];

export type CoverageLink = CoverageItem & { step: number | null; stepLabel: string; fieldId: string };

export function coverageFieldHref(step: number, fieldId: string): string {
  return `/onboarding?step=${step}&focus=${encodeURIComponent(fieldId)}`;
}

export function coverageLinks(input: CoverageInput): CoverageLink[] {
  const readyById = new Map(coverageItems(input).map((item) => [item.id, item]));
  return PLACEMENTS.map((place) => {
    const item = readyById.get(place.id);
    const stepLabel = place.step == null ? "Always answered" : WIZARD_STEPS[place.step];
    return {
      id: place.id,
      label: item?.label || place.id,
      ready: Boolean(item?.ready),
      step: place.step,
      stepLabel,
      fieldId: place.fieldId,
    };
  });
}

export function coverageGroups(input: CoverageInput): { label: string; step: number | null; items: CoverageLink[] }[] {
  const groups: { label: string; step: number | null; items: CoverageLink[] }[] = [];
  for (const link of coverageLinks(input)) {
    const current = groups[groups.length - 1];
    if (!current || current.label !== link.stepLabel) groups.push({ label: link.stepLabel, step: link.step, items: [link] });
    else current.items.push(link);
  }
  return groups;
}
