-- Additive self-serve schema. Does not delete or rewrite existing rows.
-- New NOT NULL columns use constant defaults so Postgres 15 does not rewrite the table.

alter table public.clinics
  add column if not exists directions text,
  add column if not exists booking_note text,
  add column if not exists about text,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists onboarding_complete boolean not null default false,
  add column if not exists billing_alert text;

alter table public.chat_messages
  add column if not exists session_id text,
  add column if not exists source text not null default 'legacy';

create index if not exists clinics_user_id_idx on public.clinics (user_id);
create index if not exists clinics_stripe_customer_idx
  on public.clinics (stripe_customer_id)
  where stripe_customer_id is not null;
create index if not exists chat_messages_clinic_created_idx
  on public.chat_messages (clinic_id, created_at desc);

create table if not exists public.visitor_leads (
  id uuid primary key default gen_random_uuid(),
  clinic_id text not null references public.clinics (clinic_id) on delete cascade,
  visitor_name text not null,
  contact text not null,
  reason text not null,
  session_id text,
  email_status text not null default 'pending',
  email_error text,
  created_at timestamptz not null default now(),
  constraint visitor_leads_name_len check (char_length(visitor_name) between 1 and 80),
  constraint visitor_leads_contact_len check (char_length(contact) between 3 and 160),
  constraint visitor_leads_reason_len check (char_length(reason) between 1 and 300)
);

create index if not exists visitor_leads_clinic_created_idx
  on public.visitor_leads (clinic_id, created_at desc);

alter table public.visitor_leads enable row level security;

create table if not exists public.usage_monthly (
  clinic_id text not null references public.clinics (clinic_id) on delete cascade,
  month date not null,
  message_count integer not null default 0,
  primary key (clinic_id, month),
  constraint usage_monthly_count_nonnegative check (message_count >= 0)
);

alter table public.usage_monthly enable row level security;

create policy "Owners read their visitor leads"
  on public.visitor_leads
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.clinics c
      where c.clinic_id = visitor_leads.clinic_id
        and c.user_id = (select auth.uid())
    )
  );

create policy "Owners read their usage"
  on public.usage_monthly
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.clinics c
      where c.clinic_id = usage_monthly.clinic_id
        and c.user_id = (select auth.uid())
    )
  );

revoke all on table public.visitor_leads from anon;
revoke all on table public.usage_monthly from anon;
grant select on table public.visitor_leads to authenticated;
grant select on table public.usage_monthly to authenticated;

-- Practice owners can edit the knowledge base, not billing columns.
-- Billing writes go through security-definer functions below (table owner),
-- so a signed-in user cannot attach someone else's Stripe customer.
revoke update on table public.clinics from authenticated, anon;
grant update (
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
  custom_header_title,
  custom_header_subtitle,
  custom_intro_message,
  custom_intro_subtitle,
  custom_common_questions,
  updated_at
) on table public.clinics to authenticated;

revoke insert on table public.clinics from anon;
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

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_secrets (
  name text primary key,
  value text not null
);

insert into private.app_secrets (name, value)
select 'billing_writer', encode(gen_random_bytes(32), 'hex')
where not exists (
  select 1 from private.app_secrets where name = 'billing_writer'
);

revoke all on table private.app_secrets from public, anon, authenticated;

create or replace function private.secret_matches(p_secret text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select coalesce(
    p_secret is not null
    and length(p_secret) >= 32
    and exists (
      select 1
      from private.app_secrets s
      where s.name = 'billing_writer'
        and s.value = p_secret
    ),
    false
  );
$$;

revoke all on function private.secret_matches(text) from public, anon, authenticated;

create or replace function public.get_widget_header(p_clinic_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', c.name,
    'phone', c.phone
  )
  from public.clinics c
  where c.clinic_id = p_clinic_id
    and c.subscription_status in ('trialing', 'active');
$$;

revoke all on function public.get_widget_header(text) from public;
grant execute on function public.get_widget_header(text) to anon, authenticated;

create or replace function public.load_widget_knowledge(p_secret text, p_clinic_id text)
returns jsonb
language plpgsql
stable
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
  );
end;
$$;

revoke all on function public.load_widget_knowledge(text, text) from public;
grant execute on function public.load_widget_knowledge(text, text) to anon, authenticated;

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

revoke all on function public.record_widget_turn(text, text, text, text, text) from public;
grant execute on function public.record_widget_turn(text, text, text, text, text) to anon, authenticated;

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
    and subscription_status in ('trialing', 'active');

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

revoke all on function public.record_visitor_lead(text, text, text, text, text, text) from public;
grant execute on function public.record_visitor_lead(text, text, text, text, text, text) to anon, authenticated;

create or replace function public.mark_lead_email(
  p_secret text,
  p_lead_id uuid,
  p_status text,
  p_error text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;

  if p_status not in ('sent', 'failed', 'skipped') then
    raise exception 'bad_status';
  end if;

  update public.visitor_leads
  set
    email_status = p_status,
    email_error = nullif(left(coalesce(p_error, ''), 300), '')
  where id = p_lead_id;
end;
$$;

revoke all on function public.mark_lead_email(text, uuid, text, text) from public;
grant execute on function public.mark_lead_email(text, uuid, text, text) to anon, authenticated;

create or replace function public.attach_stripe_customer(
  p_secret text,
  p_clinic_id text,
  p_user_id uuid,
  p_customer_id text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;

  if p_customer_id is null or p_customer_id !~ '^cus_' then
    raise exception 'bad_customer';
  end if;

  update public.clinics
  set
    stripe_customer_id = p_customer_id,
    updated_at = now()
  where clinic_id = p_clinic_id
    and user_id = p_user_id
    and (stripe_customer_id is null or stripe_customer_id = p_customer_id);

  if not found then
    raise exception 'clinic_not_found';
  end if;
end;
$$;

revoke all on function public.attach_stripe_customer(text, text, uuid, text) from public;
grant execute on function public.attach_stripe_customer(text, text, uuid, text) to anon, authenticated;

create or replace function public.apply_billing_update(
  p_secret text,
  p_customer_id text,
  p_subscription_id text,
  p_status text,
  p_trial_end timestamptz,
  p_alert text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;

  if p_status is not null and p_status not in (
    'trialing', 'active', 'past_due', 'canceled', 'unpaid',
    'incomplete', 'incomplete_expired', 'paused', 'inactive'
  ) then
    raise exception 'bad_status';
  end if;

  update public.clinics
  set
    stripe_subscription_id = coalesce(p_subscription_id, stripe_subscription_id),
    subscription_status = coalesce(p_status, subscription_status),
    trial_ends_at = coalesce(p_trial_end, trial_ends_at),
    billing_alert = case
      when p_alert is null then billing_alert
      when p_alert = '' then null
      else left(p_alert, 300)
    end,
    updated_at = now()
  where stripe_customer_id = p_customer_id;
end;
$$;

revoke all on function public.apply_billing_update(text, text, text, text, timestamptz, text) from public;
grant execute on function public.apply_billing_update(text, text, text, text, timestamptz, text) to anon, authenticated;

notify pgrst, 'reload schema';
