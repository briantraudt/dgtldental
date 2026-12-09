-- Let the live chat read the structured profile. Legacy fields stay in the payload.
create or replace function public.load_widget_knowledge(p_secret text, p_clinic_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;

  return (
    select jsonb_build_object(
      'clinicId', c.clinic_id,
      'name', c.name,
      'phone', c.phone,
      'address', c.address,
      'hours', c.office_hours,
      'services', to_jsonb(c.services_offered),
      'insurance', to_jsonb(c.insurance_accepted),
      'directions', c.directions,
      'bookingNote', c.booking_note,
      'about', c.about,
      'emergency', c.emergency_instructions,
      'profile', c.profile,
      'qa', coalesce((
        select jsonb_agg(jsonb_build_object('question', q.question, 'answer', q.answer))
        from public.custom_qa_pairs q
        where q.clinic_id = c.clinic_id
      ), '[]'::jsonb)
    )
    from public.clinics c
    where c.clinic_id = p_clinic_id
      and c.subscription_status in ('trialing', 'active')
      and coalesce((c.setup->>'live')::boolean, false)
  );
end;
$$;
