create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  slug text not null,
  website_url text,
  mission text,
  vision text,
  values text[] not null default '{}',
  audience text,
  positioning text,
  tone_of_voice text,
  preferred_vocabulary text[] not null default '{}',
  prohibited_vocabulary text[] not null default '{}',
  content_pillars text[] not null default '{}',
  visual_identity jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, slug)
);

create table if not exists public.brand_knowledge (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  title text,
  knowledge_type text not null check (knowledge_type in ('mission','about','audience','product','service','voice','guideline','faq','source','other')),
  content text not null,
  source_url text,
  source_type text not null default 'manual' check (source_type in ('manual','website','document','asset','ai_analysis')),
  metadata jsonb not null default '{}'::jsonb,
  approved boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brand_assets (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  asset_type text not null check (asset_type in ('logo','font','image','video','document','template','other')),
  storage_path text,
  mime_type text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists brands_workspace_id_idx on public.brands(workspace_id);
create index if not exists brand_knowledge_brand_id_idx on public.brand_knowledge(brand_id);
create index if not exists brand_assets_brand_id_idx on public.brand_assets(brand_id);

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.profiles (id, email)
select id, email from auth.users
on conflict (id) do update set email = excluded.email;

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.brands enable row level security;
alter table public.brand_knowledge enable row level security;
alter table public.brand_assets enable row level security;

revoke all on public.profiles, public.workspaces, public.workspace_members, public.brands, public.brand_knowledge, public.brand_assets from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspace_members to authenticated;
grant select, insert, update, delete on public.brands to authenticated;
grant select, insert, update, delete on public.brand_knowledge to authenticated;
grant select, insert, update, delete on public.brand_assets to authenticated;

create policy profiles_select_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert_own on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy workspaces_select_member on public.workspaces for select to authenticated using (public.is_workspace_member(id) or owner_id = (select auth.uid()));
create policy workspaces_insert_owner on public.workspaces for insert to authenticated with check (owner_id = (select auth.uid()));
create policy workspaces_update_owner on public.workspaces for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy workspace_members_select_member on public.workspace_members for select to authenticated using (public.is_workspace_member(workspace_id));
create policy workspace_members_insert_owner_admin on public.workspace_members for insert to authenticated with check (
  exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role in ('owner','admin')
  )
  or exists (
    select 1 from public.workspaces w
    where w.id = workspace_id and w.owner_id = (select auth.uid())
  )
);
create policy workspace_members_update_owner_admin on public.workspace_members for update to authenticated using (
  exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role in ('owner','admin')
  )
) with check (true);
create policy workspace_members_delete_owner_admin on public.workspace_members for delete to authenticated using (
  exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role in ('owner','admin')
  )
);

create policy brands_select_member on public.brands for select to authenticated using (public.is_workspace_member(workspace_id));
create policy brands_insert_member on public.brands for insert to authenticated with check (public.is_workspace_member(workspace_id) and created_by = (select auth.uid()));
create policy brands_update_member on public.brands for update to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy brands_delete_member on public.brands for delete to authenticated using (public.is_workspace_member(workspace_id));

create policy brand_knowledge_select_member on public.brand_knowledge for select to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_knowledge_insert_member on public.brand_knowledge for insert to authenticated with check (
  created_by = (select auth.uid()) and exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_knowledge_update_member on public.brand_knowledge for update to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
) with check (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_knowledge_delete_member on public.brand_knowledge for delete to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);

create policy brand_assets_select_member on public.brand_assets for select to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_assets_insert_member on public.brand_assets for insert to authenticated with check (
  created_by = (select auth.uid()) and exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_assets_update_member on public.brand_assets for update to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
) with check (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_assets_delete_member on public.brand_assets for delete to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
