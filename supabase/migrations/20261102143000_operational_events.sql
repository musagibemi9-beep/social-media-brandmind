create table if not exists public.operational_events (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique check (char_length(dedupe_key) between 1 and 240),
  category text not null check (category in (
    'publishing',
    'analytics',
    'learning',
    'oauth',
    'scheduler',
    'database',
    'system'
  )),
  severity text not null check (severity in ('info','warning','error','critical')),
  status text not null default 'open' check (status in ('open','resolved')),
  source text not null check (char_length(source) between 1 and 160),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  content_id uuid references public.content_items(id) on delete cascade,
  content_target_id uuid references public.content_targets(id) on delete cascade,
  social_account_id uuid references public.social_accounts(id) on delete cascade,
  summary text not null check (char_length(summary) between 1 and 500),
  details jsonb not null default '{}'::jsonb,
  occurrences integer not null default 1 check (occurrences > 0),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists operational_events_status_last_seen_idx
  on public.operational_events(status, last_seen_at desc);

create index if not exists operational_events_brand_last_seen_idx
  on public.operational_events(brand_id, last_seen_at desc)
  where brand_id is not null;

create index if not exists operational_events_target_idx
  on public.operational_events(content_target_id)
  where content_target_id is not null;

alter table public.operational_events enable row level security;

revoke all on public.operational_events from anon, authenticated;
grant select, insert, update, delete on public.operational_events to service_role;
