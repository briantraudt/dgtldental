-- Drop stale rate-limit rows so unknown ids cannot grow the table forever.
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

  delete from private.rate_buckets
  where window_start < now() - interval '2 days';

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
