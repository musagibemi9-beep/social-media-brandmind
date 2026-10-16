-- BrandMind campaign attribution foundation.
-- Additive migration only. Validate on a development database before production.
-- Public tracking endpoints must use a rate-limited server route with service-role access;
-- do not grant anonymous table access to event or conversion tables.

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 160),
  objective text,
  status text not null default 'draft'
    check (status in ('draft','active','paused','completed','archived')),
  starts_at timestamptz,
  ends_at timestamptz,
  budget_amount numeric(14,2) check (budget_amount is null or budget_amount >= 0),
  budget_currency char(3),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_date_order check (ends_at is null or starts_at is null or ends_at >= starts_at),
  constraint campaigns_budget_currency_pair check (
    (budget_amount is null and budget_currency is null)
    or (budget_amount is not null and budget_currency ~ '^[A-Z]{3}$')
  ),
  constraint campaigns_id_workspace_unique unique (id, workspace_id),
  constraint campaigns_brand_workspace_fk foreign key (brand_id, workspace_id)
    references public.brands(id, workspace_id) on delete cascade
);

-- Existing brands have a single-column PK; this composite unique key permits
-- database-enforced tenant consistency for all campaign-owned records.
create unique index if not exists brands_id_workspace_unique
  on public.brands(id, workspace_id);

create table if not exists public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  campaign_id uuid not null,
  code text not null check (length(trim(code)) between 1 and 100),
  discount_type text check (discount_type is null or discount_type in ('percentage','fixed_amount','other')),
  discount_value numeric(14,2) check (discount_value is null or discount_value >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  redemption_limit integer check (redemption_limit is null or redemption_limit > 0),
  status text not null default 'draft' check (status in ('draft','active','paused','expired','archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint discount_codes_date_order check (ends_at is null or starts_at is null or ends_at >= starts_at),
  constraint discount_codes_campaign_fk foreign key (campaign_id, workspace_id)
    references public.campaigns(id, workspace_id) on delete cascade,
  constraint discount_codes_id_workspace_unique unique (id, workspace_id)
);

create unique index if not exists discount_codes_normalized_unique
  on public.discount_codes(workspace_id, campaign_id, upper(trim(code)));

create table if not exists public.campaign_links (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  campaign_id uuid not null,
  slug text not null unique check (slug ~ '^[A-Za-z0-9_-]{22,128}$'),
  destination_url text not null check (length(destination_url) <= 4096),
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  discount_code_id uuid,
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_links_campaign_fk foreign key (campaign_id, workspace_id)
    references public.campaigns(id, workspace_id) on delete cascade,
  constraint campaign_links_discount_code_fk foreign key (discount_code_id, workspace_id)
    references public.discount_codes(id, workspace_id) on delete set null,
  constraint campaign_links_id_workspace_unique unique (id, workspace_id)
);

create table if not exists public.campaign_click_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  campaign_link_id uuid not null,
  occurred_at timestamptz not null default now(),
  referrer_host text,
  user_agent_family text,
  is_bot boolean not null default false,
  constraint campaign_click_events_link_fk foreign key (campaign_link_id, workspace_id)
    references public.campaign_links(id, workspace_id) on delete cascade
);

create table if not exists public.campaign_conversions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  campaign_id uuid not null,
  campaign_link_id uuid,
  discount_code_id uuid,
  source text not null check (source in ('webhook','merchant_import','manual_verified','platform_integration')),
  external_order_reference text,
  idempotency_key text not null check (length(idempotency_key) between 1 and 255),
  occurred_at timestamptz not null,
  value_amount numeric(14,2) check (value_amount is null or value_amount >= 0),
  currency char(3),
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint campaign_conversions_currency check (
    (value_amount is null and currency is null)
    or (value_amount is not null and currency ~ '^[A-Z]{3}$')
  ),
  constraint campaign_conversions_campaign_fk foreign key (campaign_id, workspace_id)
    references public.campaigns(id, workspace_id) on delete cascade,
  constraint campaign_conversions_link_fk foreign key (campaign_link_id, workspace_id)
    references public.campaign_links(id, workspace_id) on delete set null,
  constraint campaign_conversions_code_fk foreign key (discount_code_id, workspace_id)
    references public.discount_codes(id, workspace_id) on delete set null,
  constraint campaign_conversions_idempotency_unique unique (workspace_id, source, idempotency_key)
);

create index if not exists campaigns_workspace_status_idx on public.campaigns(workspace_id, status);
create index if not exists campaigns_brand_idx on public.campaigns(brand_id, created_at desc);
create index if not exists campaign_links_campaign_idx on public.campaign_links(workspace_id, campaign_id);
create index if not exists campaign_click_events_link_time_idx on public.campaign_click_events(campaign_link_id, occurred_at desc);
create index if not exists campaign_click_events_workspace_time_idx on public.campaign_click_events(workspace_id, occurred_at desc);
create index if not exists campaign_conversions_campaign_time_idx on public.campaign_conversions(workspace_id, campaign_id, occurred_at desc);
create index if not exists campaign_conversions_verified_idx on public.campaign_conversions(workspace_id, verification_status, occurred_at desc);

alter table public.campaigns enable row level security;
alter table public.discount_codes enable row level security;
alter table public.campaign_links enable row level security;
alter table public.campaign_click_events enable row level security;
alter table public.campaign_conversions enable row level security;

-- Explicitly deny direct browser access to event/conversion tables. Server routes
-- may access these through a server-only service role after verifying tenant scope.
revoke all on public.campaign_click_events, public.campaign_conversions from anon, authenticated;
revoke all on public.campaigns, public.discount_codes, public.campaign_links from anon;
grant select, insert, update, delete on public.campaigns, public.discount_codes, public.campaign_links to authenticated;

drop policy if exists campaigns_select_member on public.campaigns;
create policy campaigns_select_member on public.campaigns
  for select to authenticated using (private.is_workspace_member(workspace_id));

drop policy if exists campaigns_insert_editor on public.campaigns;
create policy campaigns_insert_editor on public.campaigns
  for insert to authenticated with check (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
    and created_by = (select auth.uid())
  );

drop policy if exists campaigns_update_editor on public.campaigns;
create policy campaigns_update_editor on public.campaigns
  for update to authenticated using (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
  ) with check (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
  );

drop policy if exists campaigns_delete_admin on public.campaigns;
create policy campaigns_delete_admin on public.campaigns
  for delete to authenticated using (
    private.workspace_actor_role(workspace_id) in ('owner','admin')
  );

drop policy if exists discount_codes_select_member on public.discount_codes;
create policy discount_codes_select_member on public.discount_codes
  for select to authenticated using (private.is_workspace_member(workspace_id));

drop policy if exists discount_codes_insert_editor on public.discount_codes;
create policy discount_codes_insert_editor on public.discount_codes
  for insert to authenticated with check (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
    and created_by = (select auth.uid())
  );

drop policy if exists discount_codes_update_editor on public.discount_codes;
create policy discount_codes_update_editor on public.discount_codes
  for update to authenticated using (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
  ) with check (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
  );

drop policy if exists discount_codes_delete_admin on public.discount_codes;
create policy discount_codes_delete_admin on public.discount_codes
  for delete to authenticated using (
    private.workspace_actor_role(workspace_id) in ('owner','admin')
  );

drop policy if exists campaign_links_select_member on public.campaign_links;
create policy campaign_links_select_member on public.campaign_links
  for select to authenticated using (private.is_workspace_member(workspace_id));

drop policy if exists campaign_links_insert_editor on public.campaign_links;
create policy campaign_links_insert_editor on public.campaign_links
  for insert to authenticated with check (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
    and created_by = (select auth.uid())
  );

drop policy if exists campaign_links_update_editor on public.campaign_links;
create policy campaign_links_update_editor on public.campaign_links
  for update to authenticated using (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
  ) with check (
    private.workspace_actor_role(workspace_id) in ('owner','admin','member')
  );

drop policy if exists campaign_links_delete_admin on public.campaign_links;
create policy campaign_links_delete_admin on public.campaign_links
  for delete to authenticated using (
    private.workspace_actor_role(workspace_id) in ('owner','admin')
  );

-- No client-facing policies are defined for click events or conversions.
-- The server-side event collector must validate the campaign/link/workspace
-- relationship and use idempotent inserts; verified conversions are never
-- accepted directly from a browser request.
