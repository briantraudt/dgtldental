-- Structured practice profile, consent records, and a go-live flag.
-- Existing paid or trial offices stay live. New offices stay off until required
-- details are confirmed. Legacy columns are copied into profile and left in place.

alter table public.clinics
  add column if not exists profile jsonb not null default '{}'::jsonb,
  add column if not exists profile_meta jsonb not null default '{}'::jsonb,
  add column if not exists profile_version integer not null default 1,
  add column if not exists setup jsonb not null default '{}'::jsonb,
  add column if not exists widget_last_seen_at timestamptz,
  add column if not exists widget_last_seen_host text;

update public.clinics
set profile = jsonb_strip_nulls(jsonb_build_object(
  'identity', jsonb_strip_nulls(jsonb_build_object('name', name, 'website', website_url, 'about', about)),
  'contact', jsonb_strip_nulls(jsonb_build_object('phone', phone, 'email', email)),
  'location', jsonb_strip_nulls(jsonb_build_object('address', address, 'directions', directions)),
  'hours', jsonb_strip_nulls(jsonb_build_object('text', office_hours)),
  'services', jsonb_build_object('labels', to_jsonb(coalesce(services_offered, '{}'::text[]))),
  'insurance', jsonb_build_object('in_network', to_jsonb(coalesce(insurance_accepted, '{}'::text[]))),
  'booking', jsonb_strip_nulls(jsonb_build_object('note', booking_note)),
  'emergency', jsonb_strip_nulls(jsonb_build_object('instructions', emergency_instructions))
))
where profile = '{}'::jsonb;

update public.clinics
set setup = coalesce(setup, '{}'::jsonb) || jsonb_build_object('live', true, 'grandfathered', true)
where subscription_status in ('trialing', 'active')
  and coalesce((setup->>'live')::boolean, false) = false;

grant update (
  profile,
  profile_meta,
  profile_version
) on table public.clinics to authenticated;

create table if not exists public.clinic_consents (
  id uuid primary key default gen_random_uuid(),
  clinic_id text not null references public.clinics(clinic_id) on delete cascade,
  user_id uuid not null,
  key text not null,
  terms_version text not null,
  accepted_at timestamptz not null default now(),
  unique (clinic_id, user_id, key, terms_version)
);

create index if not exists clinic_consents_clinic_idx on public.clinic_consents (clinic_id);

alter table public.clinic_consents enable row level security;

drop policy if exists "Owners can read consents" on public.clinic_consents;
create policy "Owners can read consents"
  on public.clinic_consents
  for select
  to authenticated
  using (public.user_owns_clinic(clinic_id));

drop policy if exists "Owners can record consents" on public.clinic_consents;
create policy "Owners can record consents"
  on public.clinic_consents
  for insert
  to authenticated
  with check (public.user_owns_clinic(clinic_id) and user_id = (select auth.uid()));

revoke all on table public.clinic_consents from anon;
grant select, insert on table public.clinic_consents to authenticated;

create table if not exists private.rate_buckets (
  bucket text primary key,
  hits integer not null,
  window_start timestamptz not null
);

revoke all on table private.rate_buckets from public, anon, authenticated;

create or replace function public.consume_rate_limit(
  p_secret text,
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits integer;
  v_start timestamptz;
begin
  if not private.secret_matches(p_secret) then
    return false;
  end if;
  if p_bucket is null or length(p_bucket) < 3 or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  select hits, window_start into v_hits, v_start
  from private.rate_buckets
  where bucket = p_bucket
  for update;

  if v_start is null or v_start < now() - make_interval(secs => p_window_seconds) then
    insert into private.rate_buckets (bucket, hits, window_start)
    values (p_bucket, 1, now())
    on conflict (bucket) do update
      set hits = 1, window_start = now();
    return true;
  end if;

  if v_hits >= p_limit then
    return false;
  end if;

  update private.rate_buckets
  set hits = hits + 1
  where bucket = p_bucket;
  return true;
end;
$$;

revoke all on function public.consume_rate_limit(text, text, integer, integer) from public;
grant execute on function public.consume_rate_limit(text, text, integer, integer) to anon, authenticated;

create or replace function public.set_practice_live(p_clinic_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.clinics%rowtype;
  v_digits text;
begin
  if not public.user_owns_clinic(p_clinic_id) then
    raise exception 'unauthorized';
  end if;

  select * into v_row from public.clinics where clinic_id = p_clinic_id;
  v_digits := regexp_replace(coalesce(v_row.phone, ''), '\D', '', 'g');
  if length(v_digits) = 11 and left(v_digits, 1) = '1' then
    v_digits := substring(v_digits from 2);
  end if;

  if length(coalesce(v_row.name, '')) < 2
    or length(v_digits) <> 10
    or coalesce(v_row.address, '') !~ '\d{5}'
    or length(coalesce(v_row.office_hours, '')) < 2
    or coalesce(array_length(v_row.services_offered, 1), 0) < 1
  then
    raise exception 'required fields are missing';
  end if;

  update public.clinics
  set setup = coalesce(setup, '{}'::jsonb) || jsonb_build_object('live', true, 'grandfathered', false, 'live_at', now()),
      onboarding_complete = true,
      updated_at = now()
  where clinic_id = p_clinic_id;

  return jsonb_build_object('live', true);
end;
$$;

revoke all on function public.set_practice_live(text) from public;
grant execute on function public.set_practice_live(text) to authenticated;

create or replace function public.get_widget_header(p_clinic_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.clinics%rowtype;
begin
  select * into v_row
  from public.clinics
  where clinic_id = p_clinic_id
    and subscription_status in ('trialing', 'active')
    and coalesce((setup->>'live')::boolean, false);

  if v_row.clinic_id is null then
    return null;
  end if;

  update public.clinics
  set widget_last_seen_at = now()
  where clinic_id = p_clinic_id;

  return jsonb_build_object('name', v_row.name, 'phone', v_row.phone);
end;
$$;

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

create or replace function public.record_widget_turn(
  p_secret text,
  p_clinic_id text,
  p_session_id text,
  p_message text,
  p_response text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := (date_trunc('month', now()))::date;
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;

  if not exists (
    select 1
    from public.clinics
    where clinic_id = p_clinic_id
      and subscription_status in ('trialing', 'active')
      and coalesce((setup->>'live')::boolean, false)
  ) then
    raise exception 'clinic_unavailable';
  end if;

  if p_message is null or char_length(p_message) < 1 or char_length(p_message) > 500 then
    raise exception 'bad_message';
  end if;

  if p_response is null or char_length(p_response) < 1 or char_length(p_response) > 2000 then
    raise exception 'bad_response';
  end if;

  insert into public.chat_messages (
    clinic_id, message_content, response_content, session_id, source
  ) values (
    p_clinic_id,
    p_message,
    p_response,
    nullif(left(coalesce(p_session_id, ''), 80), ''),
    'widget'
  );

  insert into public.usage_monthly (clinic_id, month, message_count)
  values (p_clinic_id, v_month, 1)
  on conflict (clinic_id, month)
  do update set message_count = public.usage_monthly.message_count + 1;
end;
$$;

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
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;

  select email, name into v_email, v_practice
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
    'practiceName', v_practice
  );
end;
$$;

notify pgrst, 'reload schema';
