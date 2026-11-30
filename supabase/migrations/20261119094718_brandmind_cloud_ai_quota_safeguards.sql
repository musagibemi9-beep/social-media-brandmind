-- Synced from live supabase_migrations.schema_migrations (20261119094718).
-- This is a request cap, not a measurement of billed neurons. The Cloudflare Free plan
-- must remain active, and Cloudflare's own quota remains authoritative.
create table if not exists public.brandmind_cloud_ai_reservations (
  day date not null,
  user_id uuid not null,
  kind text not null check (kind in ('content', 'layout', 'image')),
  reserved_at timestamptz not null default now()
);
alter table public.brandmind_cloud_ai_reservations enable row level security;
revoke all on public.brandmind_cloud_ai_reservations from public, anon, authenticated;
grant select, insert on public.brandmind_cloud_ai_reservations to service_role;
create index if not exists brandmind_cloud_ai_day_idx
  on public.brandmind_cloud_ai_reservations(day, user_id, kind);

create or replace function public.reserve_brandmind_cloud_ai(p_user uuid, p_kind text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d date := (now() at time zone 'UTC')::date;
begin
  if p_user is null or p_kind is null or p_kind not in ('content', 'layout', 'image') then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(41809271);
  if (select count(*) from public.brandmind_cloud_ai_reservations where day = d) >= 30 then
    return false;
  end if;
  if (select count(*) from public.brandmind_cloud_ai_reservations where day = d and user_id = p_user) >= 8 then
    return false;
  end if;
  if p_kind = 'image' and (select count(*) from public.brandmind_cloud_ai_reservations where day = d and kind = 'image') >= 8 then
    return false;
  end if;
  insert into public.brandmind_cloud_ai_reservations(day, user_id, kind) values (d, p_user, p_kind);
  return true;
end;
$$;

revoke all on function public.reserve_brandmind_cloud_ai(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_brandmind_cloud_ai(uuid, text) to service_role;
