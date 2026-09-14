create table if not exists public.content_targets (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.content_items(id) on delete cascade,
  social_account_id uuid not null references public.social_accounts(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','publishing','published','failed','canceled')),
  scheduled_at timestamptz,
  published_at timestamptz,
  provider_post_id text,
  last_error text,
  attempt_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(content_id, social_account_id)
);

create table if not exists public.publishing_attempts (
  id uuid primary key default gen_random_uuid(),
  content_target_id uuid not null references public.content_targets(id) on delete cascade,
  status text not null check (status in ('started','succeeded','failed')),
  provider_response jsonb,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists content_targets_due_idx on public.content_targets(status, scheduled_at);
create index if not exists content_targets_content_idx on public.content_targets(content_id);
create index if not exists publishing_attempts_target_idx on public.publishing_attempts(content_target_id, created_at desc);

alter table public.content_targets enable row level security;
alter table public.publishing_attempts enable row level security;

create policy "content_targets_workspace_access" on public.content_targets
for all using (
  exists (
    select 1 from public.content_items ci
    join public.brands b on b.id = ci.brand_id
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where ci.id = content_targets.content_id and wm.user_id = auth.uid()
  )
) with check (
  exists (
    select 1 from public.content_items ci
    join public.brands b on b.id = ci.brand_id
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where ci.id = content_targets.content_id and wm.user_id = auth.uid()
  )
);

create policy "publishing_attempts_workspace_access" on public.publishing_attempts
for all using (
  exists (
    select 1 from public.content_targets ct
    join public.content_items ci on ci.id = ct.content_id
    join public.brands b on b.id = ci.brand_id
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where ct.id = publishing_attempts.content_target_id and wm.user_id = auth.uid()
  )
) with check (
  exists (
    select 1 from public.content_targets ct
    join public.content_items ci on ci.id = ct.content_id
    join public.brands b on b.id = ci.brand_id
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where ct.id = publishing_attempts.content_target_id and wm.user_id = auth.uid()
  )
);
