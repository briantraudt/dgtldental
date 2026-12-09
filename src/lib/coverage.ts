import type { OfficeProfile } from "./office-profile";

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
