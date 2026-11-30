-- Stage 1-5 Schema Evolution (Master Product & Commercial Architecture):
-- 1. Align arstar_plans with Free (1 brand, 4/brand, 100 MB), Pro (3 brands, 5/brand, 10240 MiB),
--    Plus (15 brands, unlimited/brand subscription cap, 40960 MiB), Custom (explicit-only grants).
-- 2. Add scoped brand/shared extensions, grant audit log, and custom workspace policies.
-- 3. Enforce brand-level social account limits + shared-capacity opt-in inside brandmind_guard_social_account_slots().
-- 4. Add distributed-safe arstar_storage_reservations + atomic arstar_reserve_storage / release RPCs.
-- 5. Add CRM business outcome columns, unified assistant run logs, and customer success telemetry events.

-- 1. Reconcile plan catalogue with exact specification
insert into public.arstar_plans
  (key, name, tagline, monthly_usd_cents, yearly_usd_cents, brand_limit, account_limit, seat_limit,
   publication_limit, ai_action_limit, storage_mb, report_run_limit, campaign_limit, workflow_capacity,
   feature_flags, sort_order, is_public, is_reseller_tier, reseller_discount_pct)
values
  ('free', 'Free / Manage', 'Essential brand, manual workflows, CRM basics & free analytics.', 0, 0,
   1, 4, 1, 60, 50, 100, 5, 0, 0,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"best_time":true,"link_in_bio":true,"brand_kit":true,"basic_brand_intelligence":true,"basic_crm":true,"basic_ai":true,"brand_brain":false,"advanced_brand":false,"campaigns":false,"recurring_workflows":false,"mcp_access":false,"approvals":false,"bulk_design":false,"multi_brand_campaigns":false,"crm_automation":false,"automated_reporting":false,"team_collaboration":false,"client_portal":false,"white_label":false}'::jsonb,
   1, true, false, 0),
  ('pro', 'Pro / Grow', '3 brands, 5 accounts per brand, campaigns, Brand Intelligence & automation.', 999, 9900,
   3, 5, 2, 300, 1000, 10240, 50, 15, 5,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"best_time":true,"link_in_bio":true,"brand_kit":true,"basic_brand_intelligence":true,"basic_crm":true,"basic_ai":true,"brand_brain":true,"advanced_brand":true,"campaigns":true,"recurring_workflows":true,"mcp_access":true,"approvals":false,"bulk_design":false,"multi_brand_campaigns":false,"crm_automation":true,"automated_reporting":true,"team_collaboration":true,"client_portal":false,"white_label":false}'::jsonb,
   2, true, false, 0),
  ('plus', 'Plus / Scale', '15 brands, agency workflows, approvals, bulk design & cross-brand operations.', 4999, 49900,
   15, null, 10, 1500, 5000, 40960, 250, 75, 30,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"best_time":true,"link_in_bio":true,"brand_kit":true,"basic_brand_intelligence":true,"basic_crm":true,"basic_ai":true,"brand_brain":true,"advanced_brand":true,"campaigns":true,"recurring_workflows":true,"mcp_access":true,"approvals":true,"bulk_design":true,"multi_brand_campaigns":true,"crm_automation":true,"automated_reporting":true,"team_collaboration":true,"client_portal":true,"white_label":false}'::jsonb,
   3, true, false, 0),
  ('custom', 'Custom / Convert', 'Explicitly configured brand, capacity, workflow, and CRM grants.', null, null,
   1, 4, 1, 60, 50, 100, 5, 0, 0,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"best_time":true,"link_in_bio":true,"brand_kit":true,"basic_brand_intelligence":true,"basic_crm":true,"basic_ai":true,"brand_brain":false,"advanced_brand":false,"campaigns":false,"recurring_workflows":false,"mcp_access":false,"approvals":false,"bulk_design":false,"multi_brand_campaigns":false,"crm_automation":false,"automated_reporting":false,"team_collaboration":false,"client_portal":false,"white_label":false}'::jsonb,
   4, true, false, 0)
on conflict (key) do update set
  name = excluded.name,
  tagline = excluded.tagline,
  monthly_usd_cents = excluded.monthly_usd_cents,
  yearly_usd_cents = excluded.yearly_usd_cents,
  brand_limit = excluded.brand_limit,
  account_limit = excluded.account_limit,
  seat_limit = excluded.seat_limit,
  publication_limit = excluded.publication_limit,
  ai_action_limit = excluded.ai_action_limit,
  storage_mb = excluded.storage_mb,
  report_run_limit = excluded.report_run_limit,
  campaign_limit = excluded.campaign_limit,
  workflow_capacity = excluded.workflow_capacity,
  feature_flags = excluded.feature_flags,
  sort_order = excluded.sort_order,
  is_public = excluded.is_public;

-- 2. Scoped extensions, audit trail & explicit Custom workspace policy table
alter table public.arstar_extension_grants
  add column if not exists scope_type text not null default 'workspace'
    check (scope_type in ('workspace', 'brand', 'shared_capacity')),
  add column if not exists target_brand_id uuid references public.brands(id) on delete cascade,
  add column if not exists renewal_status text not null default 'manual'
    check (renewal_status in ('manual', 'auto_renew', 'canceled', 'expired', 'grace')),
  add column if not exists granted_by uuid references auth.users(id) on delete set null,
  add column if not exists grant_reason text,
  add column if not exists audit_note text;

alter table public.arstar_extension_grants drop constraint if exists arstar_extension_grants_scope_consistency_check;
alter table public.arstar_extension_grants
  add constraint arstar_extension_grants_scope_consistency_check
  check (
    (scope_type = 'brand' and target_brand_id is not null)
    or (scope_type in ('workspace', 'shared_capacity') and target_brand_id is null)
  );

create index if not exists arstar_extension_grants_target_brand_idx
  on public.arstar_extension_grants (target_brand_id)
  where target_brand_id is not null;
create index if not exists arstar_extension_grants_granted_by_idx
  on public.arstar_extension_grants (granted_by)
  where granted_by is not null;

create table if not exists public.arstar_grant_audit_log (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  grant_id uuid references public.arstar_extension_grants(id) on delete set null,
  action text not null check (action in ('granted', 'renewed', 'revoked', 'expired', 'upgraded', 'downgraded', 'policy_updated')),
  actor_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists arstar_grant_audit_log_workspace_idx on public.arstar_grant_audit_log (workspace_id, created_at desc);
create index if not exists arstar_grant_audit_log_grant_idx on public.arstar_grant_audit_log (grant_id) where grant_id is not null;
create index if not exists arstar_grant_audit_log_actor_idx on public.arstar_grant_audit_log (actor_id) where actor_id is not null;

alter table public.arstar_grant_audit_log enable row level security;
revoke all on table public.arstar_grant_audit_log from public, anon, authenticated;
grant select on table public.arstar_grant_audit_log to authenticated;
grant select, insert on table public.arstar_grant_audit_log to service_role;

drop policy if exists arstar_grant_audit_member_read on public.arstar_grant_audit_log;
create policy arstar_grant_audit_member_read on public.arstar_grant_audit_log
  for select to authenticated using (public.is_workspace_member(workspace_id));

create table if not exists public.arstar_workspace_custom_policies (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  brand_limit integer check (brand_limit is null or brand_limit >= 1),
  account_limit_per_brand integer check (account_limit_per_brand is null or account_limit_per_brand >= 1),
  seat_limit integer check (seat_limit is null or seat_limit >= 1),
  storage_mb integer check (storage_mb is null or storage_mb >= 100),
  publication_limit integer check (publication_limit is null or publication_limit >= 0),
  ai_action_limit integer check (ai_action_limit is null or ai_action_limit >= 0),
  report_run_limit integer check (report_run_limit is null or report_run_limit >= 0),
  campaign_limit integer check (campaign_limit is null or campaign_limit >= 0),
  workflow_capacity integer check (workflow_capacity is null or workflow_capacity >= 0),
  feature_flags jsonb not null default '{}'::jsonb,
  approved_by uuid references auth.users(id) on delete set null,
  notes text,
  updated_at timestamptz not null default now()
);

create index if not exists arstar_workspace_custom_policies_approved_by_idx
  on public.arstar_workspace_custom_policies (approved_by) where approved_by is not null;

alter table public.arstar_workspace_custom_policies enable row level security;
revoke all on table public.arstar_workspace_custom_policies from public, anon, authenticated;
grant select on table public.arstar_workspace_custom_policies to authenticated;
grant select, insert, update, delete on table public.arstar_workspace_custom_policies to service_role;

drop policy if exists arstar_custom_policy_member_read on public.arstar_workspace_custom_policies;
create policy arstar_custom_policy_member_read on public.arstar_workspace_custom_policies
  for select to authenticated using (public.is_workspace_member(workspace_id));

-- 3. Trial, grace period & custom policy aware plan resolution
create or replace function public.arstar_plan_for(p_workspace_id uuid)
returns public.arstar_plans
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_status text;
  v_trial_ends timestamptz;
  v_grace_ends timestamptz;
  v_effective text := 'free';
  v_is_active boolean := false;
  v_plan public.arstar_plans;
  v_custom public.arstar_workspace_custom_policies;
begin
  if (select auth.role()) = 'authenticated'
     and not public.is_workspace_member(p_workspace_id) then
    raise exception 'Not authorized for workspace.' using errcode = '42501';
  end if;

  select s.plan_key, s.payment_status, s.trial_ends_at, s.grace_ends_at
    into v_key, v_status, v_trial_ends, v_grace_ends
  from public.brandmind_workspace_subscriptions s
  where s.workspace_id = p_workspace_id
  limit 1;

  v_is_active :=
    coalesce(v_status, 'not_configured') in ('active', 'grandfathered')
    or (coalesce(v_status, '') = 'trialing' and (v_trial_ends is null or v_trial_ends > now()))
    or (coalesce(v_status, '') = 'past_due' and v_grace_ends is not null and v_grace_ends > now());

  if v_key = 'legacy' then
    v_effective := 'legacy';
  elsif v_key in ('pro', 'plus', 'custom', 'reseller') and v_is_active then
    v_effective := v_key;
  elsif v_key = 'creator' and v_is_active then
    v_effective := 'pro';
  elsif v_key = 'studio' and v_is_active then
    v_effective := 'plus';
  else
    v_effective := 'free';
  end if;

  select * into v_plan from public.arstar_plans p where p.key = v_effective limit 1;
  if not found then
    select * into v_plan from public.arstar_plans p where p.key = 'free' limit 1;
  end if;

  if v_effective = 'custom' then
    select * into v_custom
    from public.arstar_workspace_custom_policies c
    where c.workspace_id = p_workspace_id
    limit 1;

    if found then
      v_plan.brand_limit := coalesce(v_custom.brand_limit, v_plan.brand_limit);
      v_plan.account_limit := coalesce(v_custom.account_limit_per_brand, v_plan.account_limit);
      v_plan.seat_limit := coalesce(v_custom.seat_limit, v_plan.seat_limit);
      v_plan.storage_mb := coalesce(v_custom.storage_mb, v_plan.storage_mb);
      v_plan.publication_limit := coalesce(v_custom.publication_limit, v_plan.publication_limit);
      v_plan.ai_action_limit := coalesce(v_custom.ai_action_limit, v_plan.ai_action_limit);
      v_plan.report_run_limit := coalesce(v_custom.report_run_limit, v_plan.report_run_limit);
      v_plan.campaign_limit := coalesce(v_custom.campaign_limit, v_plan.campaign_limit);
      v_plan.workflow_capacity := coalesce(v_custom.workflow_capacity, v_plan.workflow_capacity);
      v_plan.feature_flags := coalesce(v_plan.feature_flags, '{}'::jsonb) || coalesce(v_custom.feature_flags, '{}'::jsonb);
    end if;
  end if;

  return v_plan;
end;
$$;

create or replace function public.arstar_entitlement(p_workspace_id uuid, p_feature text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan public.arstar_plans;
  v_flag boolean := false;
  v_ext_key text;
begin
  v_plan := public.arstar_plan_for(p_workspace_id);
  v_flag := coalesce((v_plan.feature_flags ->> p_feature), 'false')::boolean;

  -- Free CORE features and analytics remain accessible across all plans without restriction.
  if p_feature in ('analytics', 'free_insights', 'manual_core', 'csv_export', 'best_time', 'link_in_bio', 'brand_kit', 'basic_brand_intelligence', 'basic_crm', 'basic_ai') then
    return true;
  end if;

  if v_flag then
    return true;
  end if;

  -- Map capacity-only extension keys strictly OUT of feature unlocks.
  if p_feature in ('storageMB', 'brands', 'socialAccounts', 'publications', 'teamMembers', 'aiActions') then
    return false;
  end if;

  v_ext_key := case p_feature
    when 'brand_brain' then 'advancedBrand'
    when 'advanced_brand' then 'advancedBrand'
    when 'campaigns' then 'campaigns'
    when 'recurring_workflows' then 'recurringWorkflows'
    when 'multi_brand_campaigns' then 'multiBrandCampaigns'
    when 'bulk_design' then 'bulkDesign'
    when 'approvals' then 'teamWorkflows'
    when 'team_collaboration' then 'teamWorkflows'
    when 'crm' then 'crm'
    when 'crm_automation' then 'crm'
    else p_feature
  end;

  return exists (
    select 1
    from public.arstar_extension_grants g
    where g.workspace_id = p_workspace_id
      and g.extension_key in (p_feature, v_ext_key)
      and g.extension_key not in ('storageMB', 'brands', 'socialAccounts', 'publications', 'teamMembers', 'aiActions')
      and g.revoked_at is null
      and g.starts_at <= now()
      and g.expires_at > now()
  );
end;
$$;

-- 4. Brand-level social account capacity guard (with per-brand vs shared-capacity grant enforcement)
create or replace function public.arstar_brand_account_limit(p_brand_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_plan public.arstar_plans;
  v_sub_plan text;
  v_sub_status text;
  v_sub_limit integer;
  v_base integer;
  v_brand_extra integer := 0;
begin
  select b.workspace_id into v_workspace from public.brands b where b.id = p_brand_id;
  if v_workspace is null then
    raise exception 'Brand not found.' using errcode = '23503';
  end if;

  if (select auth.role()) = 'authenticated'
     and not public.is_workspace_member(v_workspace) then
    raise exception 'Not authorized for workspace.' using errcode = '42501';
  end if;

  v_plan := public.arstar_plan_for(v_workspace);
  if v_plan.account_limit is null then
    return null;
  end if;

  select s.plan_key, s.payment_status, s.account_limit
    into v_sub_plan, v_sub_status, v_sub_limit
  from public.brandmind_workspace_subscriptions s
  where s.workspace_id = v_workspace;

  v_base := v_plan.account_limit;
  if v_sub_plan = 'legacy' or (v_plan.key = 'custom' and v_sub_limit is not null) then
    v_base := greatest(coalesce(v_sub_limit, v_base), v_base);
  end if;

  select coalesce(sum(g.units), 0)::integer
    into v_brand_extra
  from public.arstar_extension_grants g
  where g.workspace_id = v_workspace
    and g.extension_key = 'socialAccounts'
    and g.revoked_at is null
    and g.starts_at <= now()
    and g.expires_at > now()
    and (
      g.target_brand_id = p_brand_id
      or (g.target_brand_id is null and g.scope_type = 'workspace')
    );

  return v_base + coalesce(v_brand_extra, 0);
end;
$$;

create or replace function public.brandmind_guard_social_account_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_plan public.arstar_plans;
  v_brand_limit integer;
  v_brand_count integer;
  v_shared_extra integer := 0;
  v_workspace_pool_limit integer;
  v_workspace_count integer;
begin
  if coalesce(new.metadata->>'brandmindArchived', 'false') = 'true' then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.brand_id = old.brand_id
     and coalesce(new.metadata->>'brandmindArchived', 'false') =
         coalesce(old.metadata->>'brandmindArchived', 'false')
  then
    return new;
  end if;
  if tg_op = 'INSERT' and exists (
    select 1 from public.social_accounts sa
    where sa.brand_id = new.brand_id
      and sa.platform = new.platform
      and sa.provider_account_id = new.provider_account_id
  ) then
    return new;
  end if;

  select b.workspace_id into v_workspace from public.brands b where b.id = new.brand_id;
  if v_workspace is null then
    raise exception 'Unknown workspace for social destination' using errcode = '23503';
  end if;

  perform 1 from public.workspaces w where w.id = v_workspace for update;

  v_plan := public.arstar_plan_for(v_workspace);
  if v_plan.account_limit is null then
    return new;
  end if;

  v_brand_limit := public.arstar_brand_account_limit(new.brand_id);

  select count(*)::integer into v_brand_count
  from public.social_accounts sa
  where sa.brand_id = new.brand_id
    and coalesce(sa.metadata->>'brandmindArchived', 'false') <> 'true'
    and (tg_op = 'INSERT' or sa.id <> new.id);

  if v_brand_count < v_brand_limit then
    return new;
  end if;

  -- Check if an active shared-capacity socialAccounts grant allows borrowing pool capacity across brands.
  select coalesce(sum(g.units), 0)::integer
    into v_shared_extra
  from public.arstar_extension_grants g
  where g.workspace_id = v_workspace
    and g.extension_key = 'socialAccounts'
    and g.scope_type = 'shared_capacity'
    and g.revoked_at is null
    and g.starts_at <= now()
    and g.expires_at > now();

  if v_shared_extra > 0 then
    v_workspace_pool_limit := public.arstar_plan_limit(v_workspace, 'accounts');
    if v_plan.key = 'pro' then
      v_workspace_pool_limit := greatest(coalesce(v_workspace_pool_limit, 0), 15 + v_shared_extra);
    end if;

    select count(*)::integer into v_workspace_count
    from public.social_accounts sa
    join public.brands b on b.id = sa.brand_id
    where b.workspace_id = v_workspace
      and coalesce(sa.metadata->>'brandmindArchived', 'false') <> 'true'
      and (tg_op = 'INSERT' or sa.id <> new.id);

    if v_workspace_pool_limit is null or v_workspace_count < v_workspace_pool_limit then
      return new;
    end if;
  end if;

  raise exception 'Social account limit reached for this brand (%, brand limit %). Add a social account extension or upgrade before connecting more.',
    v_brand_count, v_brand_limit
    using errcode = '23514';
end;
$$;

revoke all on function public.arstar_brand_account_limit(uuid) from public, anon;
grant execute on function public.arstar_brand_account_limit(uuid) to authenticated, service_role;
revoke all on function public.brandmind_guard_social_account_slots() from public, anon, authenticated;

-- 5. Distributed-safe storage reservations + updated arstar_workspace_storage_bytes
create table if not exists public.arstar_storage_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  sha256 text not null,
  byte_size bigint not null check (byte_size >= 0),
  expires_at timestamptz not null,
  released_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists arstar_storage_reservations_ws_active_idx
  on public.arstar_storage_reservations (workspace_id, expires_at)
  where released_at is null;
create index if not exists arstar_storage_reservations_brand_idx
  on public.arstar_storage_reservations (brand_id);

alter table public.arstar_storage_reservations enable row level security;
revoke all on table public.arstar_storage_reservations from public, anon, authenticated;
grant select, insert, update, delete on table public.arstar_storage_reservations to service_role;

create or replace function public.arstar_workspace_storage_bytes(p_workspace_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_bytes bigint := 0;
  v_reserved bigint := 0;
begin
  if (select auth.role()) = 'authenticated'
     and not public.is_workspace_member(p_workspace_id) then
    raise exception 'Not authorized for workspace.' using errcode = '42501';
  end if;

  if to_regclass('storage.objects') is null then
    raise exception 'STORAGE_ACCOUNTING_UNAVAILABLE: storage.objects table is unavailable.' using errcode = 'P0001';
  end if;

  select coalesce(
    sum(
      case
        when (o.metadata ->> 'size') ~ '^[0-9]+$' then (o.metadata ->> 'size')::bigint
        else 0::bigint
      end
    ),
    0::bigint
  )
    into v_bytes
  from storage.objects o
  where o.bucket_id in ('brandmind-media', 'arstar-media-staging')
    and (
      (storage.foldername(o.name))[1] = p_workspace_id::text
      or exists (
        select 1 from public.brands b
        where b.workspace_id = p_workspace_id
          and b.id::text = (storage.foldername(o.name))[1]
      )
    );

  select coalesce(sum(r.byte_size), 0::bigint)
    into v_reserved
  from public.arstar_storage_reservations r
  where r.workspace_id = p_workspace_id
    and r.released_at is null
    and r.expires_at > now();

  return coalesce(v_bytes, 0::bigint) + coalesce(v_reserved, 0::bigint);
end;
$$;

create or replace function public.arstar_reserve_storage(
  p_workspace_id uuid,
  p_brand_id uuid,
  p_sha256 text,
  p_bytes bigint,
  p_ttl_seconds integer default 120
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit_mb integer;
  v_max_bytes bigint;
  v_used_bytes bigint;
  v_existing_id uuid;
  v_res_id uuid;
begin
  if p_bytes is null or p_bytes < 0 then
    raise exception 'Invalid byte size for storage reservation.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.brands b
    where b.id = p_brand_id and b.workspace_id = p_workspace_id and b.status <> 'archived'
  ) then
    raise exception 'Brand not found or archived.' using errcode = 'P0002';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('arstar_storage:' || p_workspace_id::text)
  );

  -- Clean expired reservations in this workspace first.
  update public.arstar_storage_reservations
     set released_at = now()
   where workspace_id = p_workspace_id
     and released_at is null
     and expires_at <= now();

  -- Fast path if canonical SHA-256 asset already exists for this brand (0 net new bytes).
  select ba.id into v_existing_id
  from public.brand_assets ba
  where ba.brand_id = p_brand_id
    and ba.metadata ->> 'sha256' = p_sha256
  limit 1;

  if v_existing_id is not null then
    return jsonb_build_object(
      'reserved', true,
      'deduplicated', true,
      'reservationId', null,
      'existingAssetId', v_existing_id
    );
  end if;

  v_limit_mb := public.arstar_plan_limit(p_workspace_id, 'storage_mb');
  v_used_bytes := public.arstar_workspace_storage_bytes(p_workspace_id);

  if v_limit_mb is not null then
    v_max_bytes := v_limit_mb::bigint * 1024 * 1024;
    if v_used_bytes + p_bytes > v_max_bytes then
      raise exception 'STORAGE_LIMIT_REACHED: Workspace storage allowance (% MB) exceeded.', v_limit_mb
        using errcode = 'P0001';
    end if;
  end if;

  insert into public.arstar_storage_reservations (
    workspace_id, brand_id, sha256, byte_size, expires_at
  ) values (
    p_workspace_id,
    p_brand_id,
    p_sha256,
    p_bytes,
    now() + make_interval(secs => greatest(15, least(coalesce(p_ttl_seconds, 120), 900)))
  )
  returning id into v_res_id;

  return jsonb_build_object(
    'reserved', true,
    'deduplicated', false,
    'reservationId', v_res_id,
    'usedBytesAfterReservation', v_used_bytes + p_bytes,
    'limitMb', v_limit_mb
  );
end;
$$;

create or replace function public.arstar_release_storage_reservation(p_reservation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_reservation_id is null then
    return false;
  end if;
  update public.arstar_storage_reservations
     set released_at = now()
   where id = p_reservation_id
     and released_at is null;
  return found;
end;
$$;

revoke all on function public.arstar_reserve_storage(uuid, uuid, text, bigint, integer) from public, anon, authenticated;
grant execute on function public.arstar_reserve_storage(uuid, uuid, text, bigint, integer) to service_role;
revoke all on function public.arstar_release_storage_reservation(uuid) from public, anon, authenticated;
grant execute on function public.arstar_release_storage_reservation(uuid) to service_role;

-- 6. CRM explicit business-defined outcome tracking
alter table public.brandmind_crm_leads
  add column if not exists outcome_type text
    check (outcome_type is null or outcome_type in (
      'sale',
      'booking',
      'lead',
      'inquiry',
      'conversion',
      'no_action'
    )),
  add column if not exists outcome_value numeric(12,2)
    check (outcome_value is null or outcome_value >= 0),
  add column if not exists outcome_currency text,
  add column if not exists outcome_notes text,
  add column if not exists outcome_recorded_at timestamptz,
  add column if not exists next_action text;

-- 7. Unified Assistant execution logs + Customer Success Engine events
create table if not exists public.arstar_assistant_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  assistant_name text not null,
  action_name text not null,
  scopes_used text[] not null default '{}',
  approval_status text not null check (approval_status in ('not_required', 'user_confirmed', 'policy_blocked')),
  status text not null check (status in ('completed', 'failed', 'planned', 'blocked')),
  error_message text,
  duration_ms integer,
  request_summary jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists arstar_assistant_runs_ws_idx on public.arstar_assistant_runs (workspace_id, created_at desc);
create index if not exists arstar_assistant_runs_brand_idx on public.arstar_assistant_runs (brand_id) where brand_id is not null;
create index if not exists arstar_assistant_runs_user_idx on public.arstar_assistant_runs (user_id);

alter table public.arstar_assistant_runs enable row level security;
revoke all on table public.arstar_assistant_runs from public, anon, authenticated;
grant select, insert on table public.arstar_assistant_runs to authenticated;
grant select, insert, update on table public.arstar_assistant_runs to service_role;

drop policy if exists arstar_assistant_runs_member_read on public.arstar_assistant_runs;
create policy arstar_assistant_runs_member_read on public.arstar_assistant_runs
  for select to authenticated using (public.is_workspace_member(workspace_id));

drop policy if exists arstar_assistant_runs_member_insert on public.arstar_assistant_runs;
create policy arstar_assistant_runs_member_insert on public.arstar_assistant_runs
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_workspace_member(workspace_id)
    and (brand_id is null or exists (
      select 1 from public.brands b where b.id = brand_id and b.workspace_id = arstar_assistant_runs.workspace_id
    ))
  );

create table if not exists public.arstar_customer_success_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in (
    'recommendation_shown',
    'recommendation_helpful',
    'recommendation_not_helpful',
    'recommendation_dismissed',
    'activation_milestone',
    'retention_milestone'
  )),
  target_key text not null,
  is_synthetic boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists arstar_cs_events_ws_idx on public.arstar_customer_success_events (workspace_id, created_at desc);
create index if not exists arstar_cs_events_brand_idx on public.arstar_customer_success_events (brand_id) where brand_id is not null;
create index if not exists arstar_cs_events_user_idx on public.arstar_customer_success_events (user_id);

alter table public.arstar_customer_success_events enable row level security;
revoke all on table public.arstar_customer_success_events from public, anon, authenticated;
grant select, insert on table public.arstar_customer_success_events to authenticated;
grant select, insert, delete on table public.arstar_customer_success_events to service_role;

drop policy if exists arstar_cs_events_member_read on public.arstar_customer_success_events;
create policy arstar_cs_events_member_read on public.arstar_customer_success_events
  for select to authenticated using (public.is_workspace_member(workspace_id));

drop policy if exists arstar_cs_events_member_insert on public.arstar_customer_success_events;
create policy arstar_cs_events_member_insert on public.arstar_customer_success_events
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_workspace_member(workspace_id)
    and (brand_id is null or exists (
      select 1 from public.brands b where b.id = brand_id and b.workspace_id = arstar_customer_success_events.workspace_id
    ))
  );

-- Defense-in-depth privilege sweep on all newly created/updated objects
do $$
declare
  rec record;
begin
  for rec in
    select quote_ident(n.nspname) || '.' || quote_ident(c.relname) as fqname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    begin
      execute format('revoke truncate, trigger, references on table %s from anon, authenticated', rec.fqname);
    exception when insufficient_privilege then
      null;
    end;
  end loop;
end $$;
