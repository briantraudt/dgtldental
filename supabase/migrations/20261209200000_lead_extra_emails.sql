-- Include extra lead addresses from the practice profile when a call-back is saved.
create or replace function public.record_visitor_lead(
  p_secret text,
  p_clinic_id text,
  p_name text,
  p_contact text,
  p_reason text,
  p_session_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_email text;
  v_practice text;
  v_extra text;
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;

  select email, name, coalesce(profile #>> '{leads,emails}', '')
    into v_email, v_practice, v_extra
  from public.clinics
  where clinic_id = p_clinic_id
    and subscription_status in ('trialing', 'active')
    and coalesce((setup->>'live')::boolean, false);

  if v_email is null then
    raise exception 'clinic_unavailable';
  end if;

  if p_name is null or char_length(btrim(p_name)) < 1 or char_length(btrim(p_name)) > 80 then
    raise exception 'bad_name';
  end if;
  if p_contact is null or char_length(btrim(p_contact)) < 3 or char_length(btrim(p_contact)) > 160 then
    raise exception 'bad_contact';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 1 or char_length(btrim(p_reason)) > 300 then
    raise exception 'bad_reason';
  end if;

  insert into public.visitor_leads (clinic_id, visitor_name, contact, reason, session_id)
  values (
    p_clinic_id,
    btrim(p_name),
    btrim(p_contact),
    btrim(p_reason),
    nullif(left(coalesce(p_session_id, ''), 80), '')
  )
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'notifyEmail', v_email,
    'extraEmails', v_extra,
    'practiceName', v_practice
  );
end;
$$;
