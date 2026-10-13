alter table public.brandmind_learning_events
  add column if not exists processed_at timestamptz;

create index if not exists brandmind_learning_events_pending_idx
  on public.brandmind_learning_events (created_at asc)
  where processed_at is null;

create table if not exists public.brandmind_learning_profiles (
  brand_id uuid primary key references public.brands(id) on delete cascade,
  event_counts jsonb not null default '{}'::jsonb,
  feedback_category_counts jsonb not null default '{}'::jsonb,
  platform_counts jsonb not null default '{}'::jsonb,
  last_event_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.brandmind_learning_profiles enable row level security;
revoke all on public.brandmind_learning_profiles from anon;
grant select on public.brandmind_learning_profiles to authenticated;

drop policy if exists brandmind_learning_profiles_select_member on public.brandmind_learning_profiles;
create policy brandmind_learning_profiles_select_member
  on public.brandmind_learning_profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = brandmind_learning_profiles.brand_id
        and wm.user_id = (select auth.uid())
    )
  );
