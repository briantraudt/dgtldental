-- Signed-in users can create a practice row, but not billing fields.
revoke insert on table public.clinics from authenticated;
grant insert (
  clinic_id,
  name,
  address,
  phone,
  email,
  website_url,
  office_hours,
  services_offered,
  insurance_accepted,
  emergency_instructions,
  directions,
  booking_note,
  about,
  onboarding_complete,
  user_id
) on table public.clinics to authenticated;
