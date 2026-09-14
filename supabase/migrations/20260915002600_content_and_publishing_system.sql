create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null,
  caption text not null default '',
  hashtags jsonb not null default '[]'::jsonb,
  platform text not null default 'multi-platform',
  format text not null default 'social-post',
  objective text,
  source_content text,
  source_url text,
  ai_rationale text,
  media_urls jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft','approved','scheduled','published','archived')),
  scheduled_at timestamptz,
  published_at timestamptz,
  provider_post_ids jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists content_items_brand_id_idx on public.content_items(brand_id);
create index if not exists content_items_status_idx on public.content_items(status);
create index if not exists content_items_scheduled_at_idx on public.content_items(scheduled_at);

alter table public.content_items enable row level security;

drop policy if exists content_items_select_member on public.content_items;
drop policy if exists content_items_insert_member on public.content_items;
drop policy if exists content_items_update_member on public.content_items;
drop policy if exists content_items_delete_member on public.content_items;

create policy content_items_select_member on public.content_items for select using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = auth.uid()));
create policy content_items_insert_member on public.content_items for insert with check (created_by = auth.uid() and exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = auth.uid()));
create policy content_items_update_member on public.content_items for update using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = auth.uid())) with check (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = auth.uid()));
create policy content_items_delete_member on public.content_items for delete using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = auth.uid()));

create or replace function public.set_content_items_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists content_items_updated_at on public.content_items;
create trigger content_items_updated_at before update on public.content_items for each row execute function public.set_content_items_updated_at();
