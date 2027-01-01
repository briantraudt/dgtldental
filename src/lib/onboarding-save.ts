import type { OfficeProfile } from "./office-profile.ts";
import { officeIssues } from "./office-fields.ts";

export type Draft = {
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

export type SaveSnapshot = { clinicId: string; draft: Draft; website: string; profile: OfficeProfile; live: boolean };

// Serialize writes and capture each version before it enters the queue. Activation is
// deliberately separate: the database RPC validates the persisted fields and owns completion.
export function createOnboardingSaveQueue(
  write: (clinicId: string, update: Record<string, unknown>) => Promise<string | null>,
  activate: (clinicId: string) => Promise<string | null>,
) {
  let queue = Promise.resolve<unknown>(undefined);
  return function save(snapshot: SaveSnapshot): Promise<string | null> {
    const { clinicId, draft: next, website, profile, live } = structuredClone(snapshot);
    const job = queue.then(async () => {
      if (!clinicId) return "Still loading your office.";
      const issues = officeIssues(next);
      if (live && issues.length) return "Complete the required practice details before activating.";
      const update: Record<string, unknown> = {
        name: next.name,
        phone: next.phone,
        address: next.address,
        office_hours: next.hours,
        services_offered: next.services,
        insurance_accepted: next.insurance,
        directions: next.directions,
        booking_note: next.bookingNote || [profile.booking.method, profile.booking.url, profile.booking.cancelNote].filter(Boolean).join(". "),
        about: next.about,
        emergency_instructions: profile.emergency.instructions || "",
        profile,
        website_url: website,
        updated_at: new Date().toISOString(),
      };
      if (!live && issues.length) update.onboarding_complete = false;
      const failure = await write(clinicId, update);
      if (failure) return failure;
      return live ? await activate(clinicId) : null;
    }).catch(() => "Could not save your practice. Please try again.");
    queue = job.then(() => undefined);
    return job;
  };
}
