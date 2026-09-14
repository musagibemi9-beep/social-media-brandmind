create table if not exists public.brand_discovery_runs (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  root_url text not null,
  crawl_mode text not null check (crawl_mode in ('controlled','full')),
  status text not null default 'running' check (status in ('running','completed','failed')),
  pages_scanned integer not null default 0,
  findings_count integer not null default 0,
  error_summary text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.brand_discovery_findings (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.brand_discovery_runs(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  finding_type text not null check (finding_type in ('page','related_name','social_profile')),
  title text,
  content text not null,
  source_url text not null,
  confidence text not null default 'medium' check (confidence in ('high','medium','low')),
  review_status text not null default 'pending' check (review_status in ('approved','pending','rejected')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists brand_discovery_runs_brand_idx on public.brand_discovery_runs(brand_id, created_at desc);
create index if not exists brand_discovery_findings_run_idx on public.brand_discovery_findings(run_id, finding_type);
create index if not exists brand_discovery_findings_brand_idx on public.brand_discovery_findings(brand_id, review_status);

alter table public.brand_discovery_runs enable row level security;
alter table public.brand_discovery_findings enable row level security;

revoke all on public.brand_discovery_runs, public.brand_discovery_findings from anon;
grant select, insert, update, delete on public.brand_discovery_runs to authenticated;
grant select, insert, update, delete on public.brand_discovery_findings to authenticated;

create policy brand_discovery_runs_select_member on public.brand_discovery_runs
for select to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_discovery_runs_insert_member on public.brand_discovery_runs
for insert to authenticated with check (
  created_by = (select auth.uid()) and
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_discovery_runs_update_member on public.brand_discovery_runs
for update to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
) with check (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_discovery_runs_delete_member on public.brand_discovery_runs
for delete to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);

create policy brand_discovery_findings_select_member on public.brand_discovery_findings
for select to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_discovery_findings_insert_member on public.brand_discovery_findings
for insert to authenticated with check (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_discovery_findings_update_member on public.brand_discovery_findings
for update to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
) with check (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
create policy brand_discovery_findings_delete_member on public.brand_discovery_findings
for delete to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
);
