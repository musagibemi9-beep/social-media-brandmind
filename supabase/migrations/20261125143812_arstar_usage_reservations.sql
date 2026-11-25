-- Server-owned limits, populated only after offer activation. Empty policies disable reservations.
create table public.arstar_usage_windows (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  meter text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  allowance integer not null check (allowance >= 0),
  check (ends_at > starts_at),
  unique(workspace_id,meter,starts_at,ends_at)
);
create table public.arstar_usage_reservations (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  request_key uuid not null,
  window_id uuid not null references public.arstar_usage_windows(id),
  units integer not null check(units>0),
  state text not null check(state in ('reserved','committed','released')),
  primary key(workspace_id,request_key)
);
create index arstar_usage_reserved_window on public.arstar_usage_reservations(window_id,state);
alter table public.arstar_usage_windows enable row level security;
alter table public.arstar_usage_reservations enable row level security;
revoke all on public.arstar_usage_windows,public.arstar_usage_reservations from public,anon,authenticated;
create function public.arstar_reserve_usage(p_workspace uuid,p_window uuid,p_key uuid,p_units integer) returns text
language plpgsql set search_path='' as $$
declare w public.arstar_usage_windows; old public.arstar_usage_reservations; used bigint;
begin
  if p_units is null or p_units<=0 or p_key is null then raise exception 'Invalid reservation'; end if;
  select * into strict w from public.arstar_usage_windows where id=p_window and workspace_id=p_workspace for update;
  select * into old from public.arstar_usage_reservations where workspace_id=p_workspace and request_key=p_key;
  if found then
    if old.window_id<>p_window or old.units<>p_units then raise exception 'Conflicting request key'; end if;
    return old.state;
  end if;
  if clock_timestamp()<w.starts_at or clock_timestamp()>=w.ends_at then return 'expired'; end if;
  select coalesce(sum(units),0) into used from public.arstar_usage_reservations where window_id=p_window and state in ('reserved','committed');
  if used+p_units>w.allowance then return 'limit_reached'; end if;
  insert into public.arstar_usage_reservations values(p_workspace,p_key,p_window,p_units,'reserved');
  return 'reserved';
end $$;
create function public.arstar_settle_usage(p_workspace uuid,p_key uuid,p_state text) returns text
language plpgsql set search_path='' as $$
declare old public.arstar_usage_reservations;
begin
  if p_state is null or p_state not in ('released','committed') then raise exception 'Invalid settlement'; end if;
  select * into strict old from public.arstar_usage_reservations where workspace_id=p_workspace and request_key=p_key for update;
  if old.state=p_state then return p_state; end if;
  if old.state<>'reserved' then raise exception 'Conflicting settlement'; end if;
  update public.arstar_usage_reservations set state=p_state where workspace_id=p_workspace and request_key=p_key;
  return p_state;
end $$;
revoke all on function public.arstar_reserve_usage(uuid,uuid,uuid,integer), public.arstar_settle_usage(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.arstar_reserve_usage(uuid,uuid,uuid,integer), public.arstar_settle_usage(uuid,uuid,text) to service_role;
grant select,insert,update on public.arstar_usage_windows, public.arstar_usage_reservations to service_role;