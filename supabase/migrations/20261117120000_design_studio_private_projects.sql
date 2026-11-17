-- Owner-private, brand-scoped editable design documents.
create table if not exists public.design_studio_projects (
 id text primary key check (id ~ '^[a-zA-Z0-9-]{1,80}$'),
 owner_id uuid not null references auth.users(id) on delete cascade,
 brand_id uuid not null references public.brands(id) on delete cascade,
 name text not null check (char_length(name) <= 100),
 document jsonb not null check (jsonb_typeof(document) = 'object' and document->>'version' = '2' and octet_length(document::text) <= 4200000),
 revision integer not null default 1 check (revision > 0),
 updated_at timestamptz not null default now()
);
create index if not exists design_studio_projects_owner_brand_idx on public.design_studio_projects(owner_id,brand_id,updated_at desc);
alter table public.design_studio_projects enable row level security;
revoke all on public.design_studio_projects from public,anon,authenticated;
grant select,insert,delete on public.design_studio_projects to authenticated;
grant update(name,document,revision,updated_at) on public.design_studio_projects to authenticated;
create policy design_projects_owner_select on public.design_studio_projects for select to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));
create policy design_projects_owner_insert on public.design_studio_projects for insert to authenticated with check (owner_id=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));
create policy design_projects_owner_update on public.design_studio_projects for update to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id))) with check (owner_id=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));
create policy design_projects_owner_delete on public.design_studio_projects for delete to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));
