-- Synced from live supabase_migrations.schema_migrations (20261127103923).
-- ARSTARCOM growth features: ideas library, best-time heatmap, brand-kit public pages,
-- link-in-bio pages, competitor tracking, provider capability gate.

create table if not exists public.arstar_ideas (
  id              uuid primary key default gen_random_uuid(),
  brand_id        uuid not null references public.brands(id) on delete cascade,
  workspace_id    uuid not null references public.workspaces(id) on delete cascade,
  title           text not null,
  body            text,
  source          text not null default 'manual'
                  check (source in ('manual','discovery','ai','template','import')),
  source_id       uuid,
  tags            text[] not null default '{}',
  status          text not null default 'open'
                  check (status in ('open','used','parked','archived')),
  used_content_id uuid references public.content_items(id) on delete set null,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists arstar_ideas_brand_idx
  on public.arstar_ideas (brand_id, status, updated_at desc);

alter table public.arstar_ideas enable row level security;

drop policy if exists arstar_ideas_member on public.arstar_ideas;
create policy arstar_ideas_member on public.arstar_ideas
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

insert into public.arstar_ideas (brand_id, workspace_id, title, body, source, source_id, created_at)
select f.brand_id, b.workspace_id, left(f.title, 180), f.content, 'discovery', f.id, f.created_at
  from public.brand_discovery_findings f
  join public.brands b on b.id = f.brand_id
 where f.review_status in ('approved','accepted')
   and not exists (select 1 from public.arstar_ideas i where i.source_id = f.id)
 limit 500;

create or replace view public.arstar_best_times
with (security_invoker = true)
as
with published as (
  select sa.brand_id, sa.platform,
         extract(dow from coalesce(t.published_at, t.updated_at))::int as dow,
         extract(hour from coalesce(t.published_at, t.updated_at))::int as hour
    from public.content_targets t
    join public.social_accounts sa on sa.id = t.social_account_id
   where t.status = 'published'
     and coalesce(t.published_at, t.updated_at) > now() - interval '180 days'
)
select brand_id, platform, dow, hour, count(*) as published_posts
  from published group by 1,2,3,4;

grant select on public.arstar_best_times to authenticated;

create table if not exists public.arstar_brand_kit_pages (
  brand_id     uuid primary key references public.brands(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  slug         text not null unique,
  is_public    boolean not null default false,
  headline     text,
  accent       text default '#6500D4',
  show_palette boolean not null default true,
  show_voice   boolean not null default true,
  show_pillars boolean not null default true,
  views        bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.arstar_brand_kit_pages enable row level security;

drop policy if exists arstar_brand_kit_owner on public.arstar_brand_kit_pages;
create policy arstar_brand_kit_owner on public.arstar_brand_kit_pages
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists arstar_brand_kit_public_read on public.arstar_brand_kit_pages;
create policy arstar_brand_kit_public_read on public.arstar_brand_kit_pages
  for select to anon using (is_public = true);

create table if not exists public.arstar_link_pages (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null references public.brands(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  slug         text not null unique,
  title        text,
  bio          text,
  avatar_url   text,
  theme        jsonb not null default '{"bg":"#0B0614","fg":"#FFFFFF","accent":"#FF8A00"}'::jsonb,
  links        jsonb not null default '[]'::jsonb,
  is_public    boolean not null default true,
  views        bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.arstar_link_pages enable row level security;

drop policy if exists arstar_link_pages_owner on public.arstar_link_pages;
create policy arstar_link_pages_owner on public.arstar_link_pages
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists arstar_link_pages_public_read on public.arstar_link_pages;
create policy arstar_link_pages_public_read on public.arstar_link_pages
  for select to anon using (is_public = true);

create table if not exists public.arstar_competitors (
  id             uuid primary key default gen_random_uuid(),
  brand_id       uuid not null references public.brands(id) on delete cascade,
  workspace_id   uuid not null references public.workspaces(id) on delete cascade,
  platform       text not null,
  handle         text not null,
  display_name   text,
  profile_url    text,
  followers      bigint,
  posts          bigint,
  last_synced_at timestamptz,
  created_at     timestamptz not null default now(),
  unique (brand_id, platform, handle)
);

alter table public.arstar_competitors enable row level security;

drop policy if exists arstar_competitors_member on public.arstar_competitors;
create policy arstar_competitors_member on public.arstar_competitors
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create table if not exists public.arstar_competitor_snapshots (
  id            bigint generated always as identity primary key,
  competitor_id uuid not null references public.arstar_competitors(id) on delete cascade,
  captured_at   timestamptz not null default now(),
  followers     bigint,
  posts         bigint,
  engagement    numeric
);

alter table public.arstar_competitor_snapshots enable row level security;

drop policy if exists arstar_competitor_snapshots_member on public.arstar_competitor_snapshots;
create policy arstar_competitor_snapshots_member on public.arstar_competitor_snapshots
  for select to authenticated
  using (exists (select 1 from public.arstar_competitors c
                  where c.id = competitor_id and public.is_workspace_member(c.workspace_id)));

create table if not exists public.arstar_provider_capabilities (
  platform   text primary key,
  status     text not null default 'disabled'
             check (status in ('live','requires_payment','requires_review','pilot','disabled')),
  publishing boolean not null default false,
  analytics  boolean not null default false,
  note       text,
  updated_at timestamptz not null default now()
);

alter table public.arstar_provider_capabilities enable row level security;

drop policy if exists arstar_provider_capabilities_read on public.arstar_provider_capabilities;
create policy arstar_provider_capabilities_read on public.arstar_provider_capabilities
  for select to anon, authenticated using (true);

insert into public.arstar_provider_capabilities (platform, status, publishing, analytics, note) values
  ('facebook','live',true,true,'Pages publishing verified'),
  ('instagram','live',true,true,'Professional accounts; media rules enforced'),
  ('linkedin','live',true,true,'Personal profile publishing verified'),
  ('bluesky','live',true,true,'Text and images'),
  ('x','requires_payment',false,false,'X API returns 402: paid tier required. Disabled for publishing until funded.'),
  ('threads','requires_review',false,false,'Meta app approval pending'),
  ('tiktok','requires_review',false,false,'Provider review pending'),
  ('youtube','pilot',false,true,'Private upload pilot only'),
  ('pinterest','disabled',false,false,'Schema only'),
  ('google_business','requires_review',false,false,'OAuth prepared; location selection pending')
on conflict (platform) do update set
  status = excluded.status, publishing = excluded.publishing,
  analytics = excluded.analytics, note = excluded.note, updated_at = now();

grant select on public.arstar_provider_capabilities to anon, authenticated;
