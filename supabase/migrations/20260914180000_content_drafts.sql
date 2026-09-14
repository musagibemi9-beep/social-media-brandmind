create table if not exists public.content_drafts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  platform text not null check (platform in ('facebook','instagram','linkedin','bluesky','multi-platform')),
  content_type text not null default 'social post',
  topic text not null,
  source_content text not null,
  title text,
  caption text not null,
  hashtags text[] not null default '{}',
  rationale text,
  status text not null default 'draft' check (status in ('draft','scheduled','published','archived')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists content_drafts_brand_id_created_at_idx
  on public.content_drafts(brand_id, created_at desc);

alter table public.content_drafts enable row level security;

create policy content_drafts_select_member on public.content_drafts
  for select using (
    exists (
      select 1 from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = content_drafts.brand_id
        and wm.user_id = auth.uid()
    )
  );

create policy content_drafts_insert_member on public.content_drafts
  for insert with check (
    created_by = auth.uid()
    and exists (
      select 1 from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = content_drafts.brand_id
        and wm.user_id = auth.uid()
    )
  );

create policy content_drafts_update_member on public.content_drafts
  for update using (
    exists (
      select 1 from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = content_drafts.brand_id
        and wm.user_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = content_drafts.brand_id
        and wm.user_id = auth.uid()
    )
  );

create policy content_drafts_delete_member on public.content_drafts
  for delete using (
    exists (
      select 1 from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = content_drafts.brand_id
        and wm.user_id = auth.uid()
    )
  );
