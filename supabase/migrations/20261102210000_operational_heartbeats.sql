create table if not exists public.operational_heartbeats (
  worker_key text primary key,
  status text not null check (status in ('ok','error')),
  last_started_at timestamptz,
  last_succeeded_at timestamptz,
  last_failed_at timestamptz,
  last_error text,
  last_duration_ms integer,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.operational_heartbeats enable row level security;
revoke all on public.operational_heartbeats from anon, authenticated;
grant select, insert, update, delete on public.operational_heartbeats to service_role;

create index if not exists operational_heartbeats_updated_idx
  on public.operational_heartbeats(updated_at desc);
