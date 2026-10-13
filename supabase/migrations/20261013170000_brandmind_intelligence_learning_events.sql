create table if not exists public.brandmind_learning_events (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  content_item_id uuid references public.content_items(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in (
    'generation', 'approved', 'rejected', 'edited', 'feedback',
    'published', 'performance_observed'
  )),
  event_source text not null check (event_source in (
    'ai_workflow', 'user_action', 'publishing', 'analytics'
  )),
  feedback_text text check (feedback_text is null or char_length(feedback_text) <= 2000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists brandmind_learning_events_brand_created_idx
  on public.brandmind_learning_events (brand_id, created_at desc);

create index if not exists brandmind_learning_events_unprocessed_idx
  on public.brandmind_learning_events (created_at asc);

alter table public.brandmind_learning_events enable row level security;

revoke all on public.brandmind_learning_events from anon;
grant select, insert on public.brandmind_learning_events to authenticated;

drop policy if exists brandmind_learning_events_select_member on public.brandmind_learning_events;
create policy brandmind_learning_events_select_member
  on public.brandmind_learning_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = brandmind_learning_events.brand_id
        and wm.user_id = (select auth.uid())
    )
  );

drop policy if exists brandmind_learning_events_insert_member on public.brandmind_learning_events;
create policy brandmind_learning_events_insert_member
  on public.brandmind_learning_events
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1
      from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = brandmind_learning_events.brand_id
        and wm.user_id = (select auth.uid())
    )
  );
