-- ARSTARCOM Phase Three Schema & Hardening:
-- 1. Authoritative concurrent-safe publication quota reservations (arstar_publication_reservations + RPCs).
-- 2. Distributed-safe media operation locks (arstar_media_operation_locks + atomic reserve/delete guards).
-- 3. Fixed shared social account pool & inherited additional brand slot calculations.
-- 4. Platform Admin security registry, immutable audit logs, workspace restrictions & billing complaints.
-- 5. Extended Support Centre (messages, internal notes, audit events, CSAT, SLA statuses) & upgrade review fields.
-- 6. Persistent user preferences, Customer Success recommendation lifecycle, unified assistant runs & versioned brand knowledge.

-- ---------------------------------------------------------------------------
-- 1. Authoritative Publication Quota Reservations
-- ---------------------------------------------------------------------------
create table if not exists public.arstar_publication_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  request_key uuid not null,
  target_ids uuid[] not null default '{}',
  units integer not null check (units > 0),
  state text not null check (state in ('reserved', 'committed', 'released')),
  expires_at timestamptz not null,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, request_key)
);

create index if not exists arstar_pub_reservations_ws_active_idx
  on public.arstar_publication_reservations (workspace_id, expires_at)
  where state = 'reserved';

alter table public.arstar_publication_reservations enable row level security;
revoke all on table public.arstar_publication_reservations from public, anon, authenticated;
grant select, insert, update, delete on table public.arstar_publication_reservations to service_role;

create or replace function public.arstar_reserve_publication_slots(
  p_workspace_id uuid,
  p_target_ids uuid[],
  p_request_key uuid,
  p_ttl_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.arstar_publication_reservations;
  v_limit integer;
  v_month_start timestamptz;
  v_month_end timestamptz;
  v_committed bigint := 0;
  v_reserved bigint := 0;
  v_incoming bigint := 0;
  v_distinct_targets uuid[];
  v_res_id uuid;
begin
  if p_workspace_id is null or p_request_key is null or coalesce(array_length(p_target_ids, 1), 0) = 0 then
    raise exception 'Invalid publication reservation parameters.' using errcode = '22023';
  end if;

  if not exists (select 1 from public.workspaces w where w.id = p_workspace_id) then
    raise exception 'Workspace not found.' using errcode = 'P0002';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('arstar_pub:' || p_workspace_id::text)
  );

  -- Expire timed-out reservations before reading capacity.
  update public.arstar_publication_reservations
     set state = 'released',
         settled_at = now()
   where workspace_id = p_workspace_id
     and state = 'reserved'
     and expires_at <= now();

  select array_agg(distinct t) into v_distinct_targets
  from unnest(p_target_ids) as t
  where t is not null;

  if coalesce(array_length(v_distinct_targets, 1), 0) = 0 then
    raise exception 'At least one target ID is required.' using errcode = '22023';
  end if;

  -- Check idempotent replay of same request_key.
  select * into v_existing
  from public.arstar_publication_reservations
  where workspace_id = p_workspace_id
    and request_key = p_request_key
  limit 1;

  if found then
    return jsonb_build_object(
      'reserved', v_existing.state in ('reserved', 'committed'),
      'reservationId', v_existing.id,
      'state', v_existing.state,
      'idempotent', true,
      'units', v_existing.units
    );
  end if;

  v_limit := public.arstar_plan_limit(p_workspace_id, 'publications');
  v_month_start := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  v_month_end := (date_trunc('month', now() at time zone 'UTC') + interval '1 month') at time zone 'UTC';

  select count(*)::bigint into v_committed
  from public.arstar_publication_usage u
  where u.workspace_id = p_workspace_id
    and u.published_at >= v_month_start
    and u.published_at < v_month_end;

  select count(distinct tid)::bigint into v_reserved
  from public.arstar_publication_reservations r
  cross join lateral unnest(r.target_ids) as tid
  where r.workspace_id = p_workspace_id
    and r.state = 'reserved'
    and r.expires_at > now()
    and not exists (
      select 1 from public.arstar_publication_usage u where u.target_id = tid
    );

  select count(*)::bigint into v_incoming
  from unnest(v_distinct_targets) as tid
  where not exists (
    select 1 from public.arstar_publication_usage u where u.target_id = tid
  );

  if v_limit is not null and (v_committed + v_reserved + v_incoming) > v_limit then
    raise exception 'PUBLICATION_LIMIT_REACHED: Monthly publication allowance (% / month UTC) reached (committed %, reserved %, incoming %).',
      v_limit, v_committed, v_reserved, v_incoming
      using errcode = 'P0001';
  end if;

  insert into public.arstar_publication_reservations (
    workspace_id, request_key, target_ids, units, state, expires_at
  ) values (
    p_workspace_id,
    p_request_key,
    v_distinct_targets,
    greatest(1, array_length(v_distinct_targets, 1)),
    'reserved',
    now() + make_interval(secs => greatest(30, least(coalesce(p_ttl_seconds, 300), 1800)))
  )
  returning id into v_res_id;

  return jsonb_build_object(
    'reserved', true,
    'reservationId', v_res_id,
    'state', 'reserved',
    'idempotent', false,
    'committed', v_committed,
    'activeReserved', v_reserved + v_incoming,
    'limit', v_limit
  );
end;
$$;

create or replace function public.arstar_settle_publication_reservation(
  p_workspace_id uuid,
  p_request_key uuid,
  p_state text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_state is null or p_state not in ('committed', 'released') then
    raise exception 'Invalid publication reservation settlement state.' using errcode = '22023';
  end if;

  update public.arstar_publication_reservations
     set state = p_state,
         settled_at = coalesce(settled_at, now())
   where workspace_id = p_workspace_id
     and request_key = p_request_key
     and state = 'reserved';

  return found;
end;
$$;

revoke all on function public.arstar_reserve_publication_slots(uuid, uuid[], uuid, integer) from public, anon, authenticated;
grant execute on function public.arstar_reserve_publication_slots(uuid, uuid[], uuid, integer) to service_role;
revoke all on function public.arstar_settle_publication_reservation(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.arstar_settle_publication_reservation(uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Distributed-Safe Media Operation Locks (Registration & Deletion)
-- ---------------------------------------------------------------------------
create table if not exists public.arstar_media_operation_locks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  asset_id uuid,
  sha256 text not null,
  operation text not null check (operation in ('register', 'delete')),
  expires_at timestamptz not null,
  released_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists arstar_media_locks_ws_sha_idx
  on public.arstar_media_operation_locks (workspace_id, sha256, operation)
  where released_at is null;
create index if not exists arstar_media_locks_brand_idx
  on public.arstar_media_operation_locks (brand_id);

alter table public.arstar_media_operation_locks enable row level security;
revoke all on table public.arstar_media_operation_locks from public, anon, authenticated;
grant select, insert, update, delete on table public.arstar_media_operation_locks to service_role;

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

  -- Unified media + storage advisory lock prevents cross-serverless register/delete races.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('arstar_media:' || p_workspace_id::text)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('arstar_storage:' || p_workspace_id::text)
  );

  -- Clean expired reservations & locks in this workspace first.
  update public.arstar_storage_reservations
     set released_at = now()
   where workspace_id = p_workspace_id
     and released_at is null
     and expires_at <= now();

  update public.arstar_media_operation_locks
     set released_at = now()
   where workspace_id = p_workspace_id
     and released_at is null
     and expires_at <= now();

  -- If another container is mid-delete on this exact SHA-256 asset, block racing registration cleanly.
  if exists (
    select 1 from public.arstar_media_operation_locks l
    where l.workspace_id = p_workspace_id
      and l.sha256 = p_sha256
      and l.operation = 'delete'
      and l.released_at is null
      and l.expires_at > now()
  ) then
    raise exception 'MEDIA_OPERATION_CONFLICT: Asset deletion is currently in progress. Please retry momentarily.'
      using errcode = 'P0001';
  end if;

  -- Fast path if canonical SHA-256 asset already exists for this brand (0 net new bytes).
  select ba.id into v_existing_id
  from public.brand_assets ba
  where ba.brand_id = p_brand_id
    and ba.metadata ->> 'sha256' = p_sha256
  limit 1;

  if v_existing_id is not null then
    -- Create a zero-byte active reservation lease so concurrent deletes hold off until registration finishes.
    insert into public.arstar_storage_reservations (
      workspace_id, brand_id, sha256, byte_size, expires_at
    ) values (
      p_workspace_id, p_brand_id, p_sha256, 0,
      now() + make_interval(secs => greatest(15, least(coalesce(p_ttl_seconds, 120), 900)))
    )
    returning id into v_res_id;

    return jsonb_build_object(
      'reserved', true,
      'deduplicated', true,
      'reservationId', v_res_id,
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

create or replace function public.arstar_acquire_media_delete_lock(
  p_workspace_id uuid,
  p_brand_id uuid,
  p_asset_id uuid,
  p_sha256 text,
  p_ttl_seconds integer default 60
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lock_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('arstar_media:' || p_workspace_id::text)
  );

  update public.arstar_storage_reservations
     set released_at = now()
   where workspace_id = p_workspace_id
     and released_at is null
     and expires_at <= now();

  update public.arstar_media_operation_locks
     set released_at = now()
   where workspace_id = p_workspace_id
     and released_at is null
     and expires_at <= now();

  if p_sha256 is not null and p_sha256 <> '' then
    if exists (
      select 1 from public.arstar_storage_reservations r
      where r.workspace_id = p_workspace_id
        and r.sha256 = p_sha256
        and r.released_at is null
        and r.expires_at > now()
    ) or exists (
      select 1 from public.arstar_media_operation_locks l
      where l.workspace_id = p_workspace_id
        and l.sha256 = p_sha256
        and l.released_at is null
        and l.expires_at > now()
    ) then
      raise exception 'ASSET_IN_USE: A concurrent media upload or deletion is active for this file.'
        using errcode = 'P0001';
    end if;
  end if;

  insert into public.arstar_media_operation_locks (
    workspace_id, brand_id, asset_id, sha256, operation, expires_at
  ) values (
    p_workspace_id,
    p_brand_id,
    p_asset_id,
    coalesce(p_sha256, p_asset_id::text),
    'delete',
    now() + make_interval(secs => greatest(15, least(coalesce(p_ttl_seconds, 60), 300)))
  )
  returning id into v_lock_id;

  return v_lock_id;
end;
$$;

create or replace function public.arstar_release_media_lock(p_lock_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_lock_id is null then
    return false;
  end if;
  update public.arstar_media_operation_locks
     set released_at = now()
   where id = p_lock_id
     and released_at is null;
  return found;
end;
$$;

revoke all on function public.arstar_acquire_media_delete_lock(uuid, uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.arstar_acquire_media_delete_lock(uuid, uuid, uuid, text, integer) to service_role;
revoke all on function public.arstar_release_media_lock(uuid) from public, anon, authenticated;
grant execute on function public.arstar_release_media_lock(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Shared Social Account Allowance & Inherited Additional Brand Capacity
-- ---------------------------------------------------------------------------
create or replace function public.arstar_plan_limit(p_workspace_id uuid, p_metric text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan public.arstar_plans;
  v_base integer;
  v_effective_brands integer;
  v_ext_key text;
  v_extra integer := 0;
begin
  v_plan := public.arstar_plan_for(p_workspace_id);

  if p_metric = 'accounts' then
    if v_plan.account_limit is null then
      return null;
    end if;
    v_effective_brands := public.arstar_plan_limit(p_workspace_id, 'brands');
    if v_effective_brands is null then
      return null;
    end if;
    v_base := v_plan.account_limit * v_effective_brands;
    select coalesce(sum(g.units), 0)::integer
      into v_extra
    from public.arstar_extension_grants g
    where g.workspace_id = p_workspace_id
      and g.extension_key = 'socialAccounts'
      and g.revoked_at is null
      and g.starts_at <= now()
      and g.expires_at > now();
    return v_base + coalesce(v_extra, 0);
  end if;

  v_base := case p_metric
    when 'brands'       then v_plan.brand_limit
    when 'seats'        then v_plan.seat_limit
    when 'publications' then v_plan.publication_limit
    when 'ai_actions'   then v_plan.ai_action_limit
    when 'storage_mb'   then v_plan.storage_mb
    when 'reports'      then v_plan.report_run_limit
    when 'campaigns'    then v_plan.campaign_limit
    else null
  end;

  if v_base is null then
    return null;
  end if;

  v_ext_key := case p_metric
    when 'brands'       then 'brands'
    when 'seats'        then 'teamMembers'
    when 'publications' then 'publications'
    when 'ai_actions'   then 'aiActions'
    when 'storage_mb'   then 'storageMB'
    else null
  end;

  if v_ext_key is not null then
    select coalesce(sum(g.units), 0)::integer
      into v_extra
    from public.arstar_extension_grants g
    where g.workspace_id = p_workspace_id
      and g.extension_key = v_ext_key
      and g.revoked_at is null
      and g.starts_at <= now()
      and g.expires_at > now();
  end if;

  return v_base + coalesce(v_extra, 0);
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

-- ---------------------------------------------------------------------------
-- 4. Platform Admin Security, Immutable Audit Logs, Workspace Restrictions & Complaints
-- ---------------------------------------------------------------------------
create table if not exists public.arstar_platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin', 'support_agent', 'billing_admin', 'security_auditor', 'read_only_admin')),
  status text not null default 'active' check (status in ('active', 'suspended', 'revoked')),
  require_mfa boolean not null default true,
  granted_by uuid references auth.users(id) on delete set null,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists arstar_platform_admins_granted_by_idx
  on public.arstar_platform_admins (granted_by) where granted_by is not null;

alter table public.arstar_platform_admins enable row level security;
revoke all on table public.arstar_platform_admins from public, anon, authenticated;
grant select, insert, update on table public.arstar_platform_admins to service_role;

create table if not exists public.arstar_admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text,
  workspace_id uuid references public.workspaces(id) on delete set null,
  reason text not null check (char_length(trim(reason)) >= 3),
  confirmed boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists arstar_admin_audit_logs_created_idx on public.arstar_admin_audit_logs (created_at desc);
create index if not exists arstar_admin_audit_logs_actor_idx on public.arstar_admin_audit_logs (actor_user_id, created_at desc);
create index if not exists arstar_admin_audit_logs_ws_idx on public.arstar_admin_audit_logs (workspace_id) where workspace_id is not null;

alter table public.arstar_admin_audit_logs enable row level security;
revoke all on table public.arstar_admin_audit_logs from public, anon, authenticated;
grant select, insert on table public.arstar_admin_audit_logs to service_role;

create table if not exists public.arstar_workspace_restrictions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  restriction_type text not null check (restriction_type in ('support_hold', 'publishing_paused', 'ai_paused', 'account_restricted')),
  reason text not null check (char_length(trim(reason)) >= 3),
  created_by uuid references auth.users(id) on delete set null,
  active boolean not null default true,
  lifted_at timestamptz,
  lifted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists arstar_ws_restrictions_ws_idx on public.arstar_workspace_restrictions (workspace_id, active);
create index if not exists arstar_ws_restrictions_created_by_idx on public.arstar_workspace_restrictions (created_by) where created_by is not null;
create index if not exists arstar_ws_restrictions_lifted_by_idx on public.arstar_workspace_restrictions (lifted_by) where lifted_by is not null;

alter table public.arstar_workspace_restrictions enable row level security;
revoke all on table public.arstar_workspace_restrictions from public, anon, authenticated;
grant select, insert, update on table public.arstar_workspace_restrictions to service_role;

create table if not exists public.arstar_billing_complaints (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  category text not null check (category in ('quota_confusion', 'upgrade_delay', 'extension_expiry', 'plan_mismatch', 'other')),
  summary text not null check (char_length(trim(summary)) >= 5),
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  resolved_by uuid references auth.users(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists arstar_billing_complaints_ws_idx on public.arstar_billing_complaints (workspace_id, created_at desc);
create index if not exists arstar_billing_complaints_user_idx on public.arstar_billing_complaints (user_id) where user_id is not null;
create index if not exists arstar_billing_complaints_resolved_by_idx on public.arstar_billing_complaints (resolved_by) where resolved_by is not null;

alter table public.arstar_billing_complaints enable row level security;
revoke all on table public.arstar_billing_complaints from public, anon, authenticated;
grant select, insert, update on table public.arstar_billing_complaints to service_role;

-- ---------------------------------------------------------------------------
-- 5. Extended Support Centre & Upgrade Review Extensions
-- ---------------------------------------------------------------------------
alter table public.brandmind_support_requests drop constraint if exists brandmind_support_requests_status_check;
alter table public.brandmind_support_requests
  add column if not exists ticket_number text,
  add column if not exists workspace_id uuid references public.workspaces(id) on delete set null,
  add column if not exists brand_id uuid references public.brands(id) on delete set null,
  add column if not exists subject text,
  add column if not exists priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  add column if not exists assigned_to uuid references auth.users(id) on delete set null,
  add column if not exists escalated_to text,
  add column if not exists resolution_summary text,
  add column if not exists csat_rating smallint check (csat_rating is null or (csat_rating >= 1 and csat_rating <= 5)),
  add column if not exists csat_comment text,
  add column if not exists csat_submitted_at timestamptz,
  add column if not exists first_response_at timestamptz,
  add column if not exists resolved_at timestamptz,
  add column if not exists closed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists plan_tier_snapshot text;

update public.brandmind_support_requests
   set ticket_number = coalesce(ticket_number, 'ARST-' || upper(substr(replace(id::text, '-', ''), 1, 8)))
 where ticket_number is null;

alter table public.brandmind_support_requests
  add constraint brandmind_support_requests_status_check
  check (status in ('new', 'in_progress', 'awaiting_customer', 'resolved', 'closed'));

create unique index if not exists brandmind_support_requests_ticket_number_uq
  on public.brandmind_support_requests (ticket_number) where ticket_number is not null;
create index if not exists brandmind_support_requests_ws_idx
  on public.brandmind_support_requests (workspace_id) where workspace_id is not null;
create index if not exists brandmind_support_requests_brand_idx
  on public.brandmind_support_requests (brand_id) where brand_id is not null;
create index if not exists brandmind_support_requests_assigned_idx
  on public.brandmind_support_requests (assigned_to) where assigned_to is not null;

create table if not exists public.brandmind_support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.brandmind_support_requests(id) on delete cascade,
  author_type text not null check (author_type in ('customer', 'admin', 'system')),
  author_user_id uuid references auth.users(id) on delete set null,
  is_internal_note boolean not null default false,
  body text not null check (char_length(trim(body)) >= 1 and char_length(body) <= 4000),
  delivery_status text not null default 'recorded'
    check (delivery_status in ('recorded', 'queued_in_app', 'email_not_configured', 'email_sent', 'email_failed')),
  created_at timestamptz not null default now()
);

create index if not exists brandmind_support_messages_ticket_idx on public.brandmind_support_messages (ticket_id, created_at asc);
create index if not exists brandmind_support_messages_author_idx on public.brandmind_support_messages (author_user_id) where author_user_id is not null;

alter table public.brandmind_support_messages enable row level security;
revoke all on table public.brandmind_support_messages from public, anon, authenticated;
grant select, insert on table public.brandmind_support_messages to service_role;

create table if not exists public.brandmind_support_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.brandmind_support_requests(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_type text not null check (actor_type in ('customer', 'admin', 'system')),
  event_type text not null,
  from_value text,
  to_value text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists brandmind_support_events_ticket_idx on public.brandmind_support_events (ticket_id, created_at asc);
create index if not exists brandmind_support_events_actor_idx on public.brandmind_support_events (actor_user_id) where actor_user_id is not null;

alter table public.brandmind_support_events enable row level security;
revoke all on table public.brandmind_support_events from public, anon, authenticated;
grant select, insert on table public.brandmind_support_events to service_role;

alter table public.brandmind_upgrade_requests
  add column if not exists status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'deferred', 'test_granted', 'expired')),
  add column if not exists request_type text not null default 'upgrade'
    check (request_type in ('upgrade', 'storage_package', 'extension', 'custom_plan', 'trial')),
  add column if not exists requested_units integer,
  add column if not exists notes text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_note text,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists brandmind_upgrade_requests_reviewed_by_idx
  on public.brandmind_upgrade_requests (reviewed_by) where reviewed_by is not null;
create index if not exists brandmind_upgrade_requests_status_idx
  on public.brandmind_upgrade_requests (status, created_at desc);

-- ---------------------------------------------------------------------------
-- 6. User Preferences, CSE Lifecycle, Assistant Orchestration & Knowledge Versions
-- ---------------------------------------------------------------------------
create table if not exists public.arstar_user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete set null,
  role text,
  business_category text,
  objectives text[] not null default '{}',
  challenges text[] not null default '{}',
  existing_tools text[] not null default '{}',
  target_platforms text[] not null default '{}',
  experience_level text,
  preferred_workflows text[] not null default '{}',
  automation_preference text,
  pinned_tool_ids text[] not null default '{}',
  hidden_tool_ids text[] not null default '{}',
  tool_order_ids text[] not null default '{}',
  cse_opt_out boolean not null default false,
  dismissed_rec_keys text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create index if not exists arstar_user_preferences_ws_idx
  on public.arstar_user_preferences (workspace_id) where workspace_id is not null;

alter table public.arstar_user_preferences enable row level security;
revoke all on table public.arstar_user_preferences from public, anon, authenticated;
grant select, insert, update, delete on table public.arstar_user_preferences to authenticated, service_role;

drop policy if exists arstar_user_prefs_owner_all on public.arstar_user_preferences;
create policy arstar_user_prefs_owner_all on public.arstar_user_preferences
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (workspace_id is null or public.is_workspace_member(workspace_id))
  );

create table if not exists public.arstar_cse_recommendations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  rec_key text not null,
  trigger_signal text not null,
  reason text not null,
  category text not null,
  is_free_option boolean not null default true,
  status text not null default 'generated'
    check (status in ('generated', 'viewed', 'accepted', 'dismissed', 'completed', 'expired')),
  viewed_at timestamptz,
  responded_at timestamptz,
  completed_at timestamptz,
  helpfulness boolean,
  verified_outcome text,
  outcome_recorded_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists arstar_cse_recs_ws_idx on public.arstar_cse_recommendations (workspace_id, created_at desc);
create index if not exists arstar_cse_recs_user_idx on public.arstar_cse_recommendations (user_id) where user_id is not null;
create index if not exists arstar_cse_recs_brand_idx on public.arstar_cse_recommendations (brand_id) where brand_id is not null;

alter table public.arstar_cse_recommendations enable row level security;
revoke all on table public.arstar_cse_recommendations from public, anon, authenticated;
grant select, insert, update on table public.arstar_cse_recommendations to authenticated, service_role;

drop policy if exists arstar_cse_recs_member_select on public.arstar_cse_recommendations;
create policy arstar_cse_recs_member_select on public.arstar_cse_recommendations
  for select to authenticated using (public.is_workspace_member(workspace_id));

drop policy if exists arstar_cse_recs_member_insert on public.arstar_cse_recommendations;
create policy arstar_cse_recs_member_insert on public.arstar_cse_recommendations
  for insert to authenticated
  with check (
    public.is_workspace_member(workspace_id)
    and (user_id is null or user_id = (select auth.uid()))
  );

drop policy if exists arstar_cse_recs_member_update on public.arstar_cse_recommendations;
create policy arstar_cse_recs_member_update on public.arstar_cse_recommendations
  for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

alter table public.arstar_assistant_runs drop constraint if exists arstar_assistant_runs_status_check;
alter table public.arstar_assistant_runs
  add column if not exists request_text text,
  add column if not exists plan_steps jsonb not null default '[]'::jsonb,
  add column if not exists permissions_check jsonb not null default '{}'::jsonb,
  add column if not exists verification_evidence jsonb not null default '{}'::jsonb,
  add column if not exists idempotency_key text,
  add column if not exists parent_run_id uuid references public.arstar_assistant_runs(id) on delete set null,
  add column if not exists canceled_at timestamptz,
  add column if not exists canceled_by uuid references auth.users(id) on delete set null,
  add column if not exists retry_count integer not null default 0,
  add column if not exists step_budget integer not null default 8;

alter table public.arstar_assistant_runs
  add constraint arstar_assistant_runs_status_check
  check (status in ('completed', 'failed', 'planned', 'blocked', 'awaiting_approval', 'executing', 'canceled'));

create unique index if not exists arstar_assistant_runs_ws_idem_uq
  on public.arstar_assistant_runs (workspace_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists arstar_assistant_runs_parent_idx
  on public.arstar_assistant_runs (parent_run_id) where parent_run_id is not null;
create index if not exists arstar_assistant_runs_canceled_by_idx
  on public.arstar_assistant_runs (canceled_by) where canceled_by is not null;

grant update on table public.arstar_assistant_runs to authenticated;
drop policy if exists arstar_assistant_runs_member_update on public.arstar_assistant_runs;
create policy arstar_assistant_runs_member_update on public.arstar_assistant_runs
  for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

alter table public.brand_knowledge
  add column if not exists category text,
  add column if not exists version_no integer not null default 1,
  add column if not exists deleted_at timestamptz;

create table if not exists public.brand_knowledge_versions (
  id uuid primary key default gen_random_uuid(),
  knowledge_id uuid not null references public.brand_knowledge(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  version_no integer not null check (version_no >= 1),
  previous_title text,
  previous_content text not null,
  previous_knowledge_type text not null,
  previous_approved boolean not null default false,
  changed_by uuid references auth.users(id) on delete set null,
  change_reason text,
  created_at timestamptz not null default now()
);

create index if not exists brand_knowledge_versions_kid_idx
  on public.brand_knowledge_versions (knowledge_id, version_no desc);
create index if not exists brand_knowledge_versions_brand_idx
  on public.brand_knowledge_versions (brand_id);
create index if not exists brand_knowledge_versions_changed_by_idx
  on public.brand_knowledge_versions (changed_by) where changed_by is not null;

alter table public.brand_knowledge_versions enable row level security;
revoke all on table public.brand_knowledge_versions from public, anon, authenticated;
grant select, insert on table public.brand_knowledge_versions to authenticated, service_role;

drop policy if exists brand_knowledge_versions_member_read on public.brand_knowledge_versions;
create policy brand_knowledge_versions_member_read on public.brand_knowledge_versions
  for select to authenticated using (
    exists (
      select 1 from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = brand_knowledge_versions.brand_id
        and wm.user_id = (select auth.uid())
    )
  );

drop policy if exists brand_knowledge_versions_member_insert on public.brand_knowledge_versions;
create policy brand_knowledge_versions_member_insert on public.brand_knowledge_versions
  for insert to authenticated
  with check (
    (changed_by is null or changed_by = (select auth.uid()))
    and exists (
      select 1 from public.brands b
      join public.workspace_members wm on wm.workspace_id = b.workspace_id
      where b.id = brand_knowledge_versions.brand_id
        and wm.user_id = (select auth.uid())
    )
  );

-- Defense-in-depth privilege sweep across all public objects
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
