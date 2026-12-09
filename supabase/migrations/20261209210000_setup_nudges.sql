create table if not exists public.nudge_log (
  clinic_id text not null references public.clinics(clinic_id) on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (clinic_id, kind)
);

alter table public.nudge_log enable row level security;
revoke all on table public.nudge_log from anon, authenticated;

create or replace function public.clinics_for_setup_nudges(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;

  update public.clinics
  set profile = jsonb_set(
    jsonb_set(coalesce(profile, '{}'::jsonb), '{nudges}', coalesce(profile->'nudges', '{}'::jsonb), true),
    '{nudges,token}',
    to_jsonb(encode(extensions.gen_random_bytes(16), 'hex')),
    true
  )
  where subscription_status in ('trialing', 'active')
    and coalesce((setup->>'live')::boolean, false) = false
    and coalesce(profile #>> '{nudges,unsubscribed}', 'false') <> 'true'
    and coalesce(profile #>> '{nudges,token}', '') = '';

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'clinicId', c.clinic_id,
      'name', c.name,
      'email', c.email,
      'token', c.profile #>> '{nudges,token}',
      'sent', (select count(*) from public.nudge_log n where n.clinic_id = c.clinic_id),
      'lastSent', (select max(sent_at) from public.nudge_log n where n.clinic_id = c.clinic_id)
    ))
    from public.clinics c
    where c.subscription_status in ('trialing', 'active')
      and coalesce((c.setup->>'live')::boolean, false) = false
      and coalesce(c.profile #>> '{nudges,unsubscribed}', 'false') <> 'true'
      and (select count(*) from public.nudge_log n where n.clinic_id = c.clinic_id) < 3
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.clinics_for_setup_nudges(text) from public;
grant execute on function public.clinics_for_setup_nudges(text) to anon, authenticated;

create or replace function public.record_setup_nudge(p_secret text, p_clinic_id text, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.secret_matches(p_secret) then
    raise exception 'unauthorized';
  end if;
  insert into public.nudge_log (clinic_id, kind)
  values (p_clinic_id, p_kind)
  on conflict (clinic_id, kind) do nothing;
end;
$$;

revoke all on function public.record_setup_nudge(text, text, text) from public;
grant execute on function public.record_setup_nudge(text, text, text) to anon, authenticated;

create or replace function public.unsubscribe_setup_nudges(p_clinic_id text, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token is null or length(p_token) < 16 then
    raise exception 'unauthorized';
  end if;
  update public.clinics
  set profile = jsonb_set(coalesce(profile, '{}'::jsonb), '{nudges,unsubscribed}', 'true'::jsonb, true)
  where clinic_id = p_clinic_id
    and profile #>> '{nudges,token}' = p_token;
end;
$$;

revoke all on function public.unsubscribe_setup_nudges(text, text) from public;
grant execute on function public.unsubscribe_setup_nudges(text, text) to anon, authenticated;
