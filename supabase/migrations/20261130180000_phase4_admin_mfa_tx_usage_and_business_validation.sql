-- ARSTARCOM Phase Four Schema & Transactional Integrity Hardening:
-- 1. Explicitly distinguish admin grants, trials, and verified paid subscriptions (never confuse admin grants with verified payment).
-- 2. Atomic PostgreSQL SECURITY DEFINER RPCs for all sensitive admin mutations + immutable audit log writes.
-- 3. Full-database aggregate admin overview RPC (zero 200-row cap).
-- 4. Storage transfer/delivery telemetry, Team B research storage packages, backup verification manifests,
--    and real-vs-internal workspace activation tracking.

-- ---------------------------------------------------------------------------
-- 1. Explicit Subscription Access Source & Payment Integrity
-- ---------------------------------------------------------------------------
alter table public.brandmind_upgrade_requests
  drop constraint if exists brandmind_upgrade_requests_plan_key_check;

alter table public.brandmind_upgrade_requests
  add constraint brandmind_upgrade_requests_plan_key_check
  check (plan_key in ('creator', 'studio', 'pro', 'plus', 'custom', 'reseller'));

alter table public.brandmind_workspace_subscriptions
  drop constraint if exists brandmind_workspace_subscriptions_payment_status_check;

alter table public.brandmind_workspace_subscriptions
  add constraint brandmind_workspace_subscriptions_payment_status_check
  check (payment_status = any (array[
    'not_configured',
    'pending',
    'active',
    'past_due',
    'cancelled',
    'free',
    'grandfathered',
    'trialing',
    'admin_granted'
  ]));

alter table public.brandmind_workspace_subscriptions
  add column if not exists access_grant_source text not null default 'free_default'
    check (access_grant_source in ('free_default', 'admin_grant', 'trial', 'verified_payment', 'reseller_manual', 'legacy_grandfather')),
  add column if not exists granted_by uuid references auth.users(id) on delete set null,
  add column if not exists grant_reason text,
  add column if not exists payment_verified_at timestamptz;

create index if not exists brandmind_workspace_subscriptions_granted_by_idx
  on public.brandmind_workspace_subscriptions (granted_by) where granted_by is not null;

update public.brandmind_workspace_subscriptions
   set access_grant_source = case
     when plan_key = 'legacy' or payment_status = 'grandfathered' then 'legacy_grandfather'
     when payment_status = 'trialing' then 'trial'
     when payment_status = 'active' and provider_subscription_id is not null then 'verified_payment'
     when payment_status = 'active' and provider_subscription_id is null then 'admin_grant'
     when payment_status = 'admin_granted' then 'admin_grant'
     else 'free_default'
   end,
   payment_status = case
     when payment_status = 'active' and provider_subscription_id is null then 'admin_granted'
     else payment_status
   end,
   payment_verified_at = case
     when payment_status = 'active' and provider_subscription_id is not null then coalesce(payment_verified_at, updated_at)
     else payment_verified_at
   end;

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
    coalesce(v_status, 'not_configured') in ('active', 'grandfathered', 'admin_granted')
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

-- ---------------------------------------------------------------------------
-- 2. Full-Database Aggregate Overview Stats RPC
-- ---------------------------------------------------------------------------
create or replace function public.arstar_admin_overview_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total_ws bigint := 0;
  v_real_ws bigint := 0;
  v_open_tickets bigint := 0;
  v_new_tickets bigint := 0;
  v_urgent_tickets bigint := 0;
  v_avg_csat numeric := null;
  v_csat_responses bigint := 0;
  v_pending_upgrades bigint := 0;
  v_open_complaints bigint := 0;
  v_active_restrictions bigint := 0;
begin
  select count(*)::bigint, count(*) filter (where coalesce(is_internal_test, false) = false)::bigint
    into v_total_ws, v_real_ws
  from public.workspaces;

  select
    count(*) filter (where status in ('new', 'in_progress', 'awaiting_customer'))::bigint,
    count(*) filter (where status = 'new')::bigint,
    count(*) filter (where priority = 'urgent' and status not in ('resolved', 'closed'))::bigint,
    round(avg(csat_rating)::numeric, 1),
    count(*) filter (where csat_rating is not null)::bigint
    into v_open_tickets, v_new_tickets, v_urgent_tickets, v_avg_csat, v_csat_responses
  from public.brandmind_support_requests;

  select count(*) filter (where status = 'pending')::bigint
    into v_pending_upgrades
  from public.brandmind_upgrade_requests;

  select count(*) filter (where status in ('open', 'investigating'))::bigint
    into v_open_complaints
  from public.arstar_billing_complaints;

  select count(*) filter (where active = true)::bigint
    into v_active_restrictions
  from public.arstar_workspace_restrictions;

  return jsonb_build_object(
    'totalWorkspaces', v_total_ws,
    'realWorkspaces', v_real_ws,
    'openTickets', v_open_tickets,
    'newTickets', v_new_tickets,
    'urgentTickets', v_urgent_tickets,
    'avgCsat', v_avg_csat,
    'csatResponses', v_csat_responses,
    'pendingUpgrades', v_pending_upgrades,
    'openBillingComplaints', v_open_complaints,
    'activeWorkspaceRestrictions', v_active_restrictions
  );
end;
$$;

revoke all on function public.arstar_admin_overview_stats() from public, anon, authenticated;
grant execute on function public.arstar_admin_overview_stats() to service_role;

-- ---------------------------------------------------------------------------
-- 3. Transactional Admin Mutation + Audit Log RPCs
-- ---------------------------------------------------------------------------
create or replace function public.arstar_admin_review_upgrade_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_upgrade_id uuid,
  p_decision text,
  p_review_note text,
  p_apply_workspace_plan boolean,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.brandmind_upgrade_requests;
  v_updated public.brandmind_upgrade_requests;
  v_target_plan text;
  v_account_limit integer := 4;
  v_payment_status text;
  v_grant_source text;
  v_trial_ends timestamptz := null;
  v_now timestamptz := now();
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;
  if p_decision not in ('approved', 'rejected', 'deferred', 'test_granted', 'expired') then
    raise exception 'Invalid upgrade review decision.' using errcode = '22023';
  end if;

  select * into v_req
  from public.brandmind_upgrade_requests
  where id = p_upgrade_id
  for update;

  if not found then
    raise exception 'UPGRADE_NOT_FOUND: Upgrade request not found.' using errcode = 'P0002';
  end if;

  update public.brandmind_upgrade_requests
     set status = p_decision,
         reviewed_by = p_actor_id,
         reviewed_at = v_now,
         review_note = coalesce(nullif(trim(p_review_note), ''), trim(p_reason)),
         updated_at = v_now
   where id = p_upgrade_id
   returning * into v_updated;

  if p_apply_workspace_plan and p_decision in ('approved', 'test_granted') then
    v_target_plan := case
      when v_req.plan_key in ('free', 'pro', 'plus', 'custom', 'reseller', 'legacy') then v_req.plan_key
      when v_req.plan_key = 'creator' then 'pro'
      when v_req.plan_key = 'studio' then 'plus'
      else 'pro'
    end;

    select coalesce(p.account_limit, 999) into v_account_limit
    from public.arstar_plans p where p.key = v_target_plan limit 1;

    if p_decision = 'test_granted' then
      v_payment_status := 'trialing';
      v_grant_source := 'trial';
      v_trial_ends := v_now + interval '14 days';
    else
      v_payment_status := 'admin_granted';
      v_grant_source := 'admin_grant';
      v_trial_ends := null;
    end if;

    insert into public.brandmind_workspace_subscriptions (
      workspace_id, plan_key, account_limit, payment_status, access_grant_source,
      granted_by, grant_reason, trial_ends_at, updated_at
    ) values (
      v_req.workspace_id, v_target_plan, coalesce(v_account_limit, 999), v_payment_status, v_grant_source,
      p_actor_id, trim(p_reason), v_trial_ends, v_now
    )
    on conflict (workspace_id) do update set
      plan_key = excluded.plan_key,
      account_limit = excluded.account_limit,
      payment_status = excluded.payment_status,
      access_grant_source = excluded.access_grant_source,
      granted_by = excluded.granted_by,
      grant_reason = excluded.grant_reason,
      trial_ends_at = excluded.trial_ends_at,
      updated_at = v_now;

    insert into public.arstar_grant_audit_log (workspace_id, action, actor_id, details)
    values (
      v_req.workspace_id,
      'upgraded',
      p_actor_id,
      jsonb_build_object(
        'decision', p_decision,
        'planKey', v_target_plan,
        'paymentStatus', v_payment_status,
        'accessGrantSource', v_grant_source,
        'reason', trim(p_reason),
        'upgradeId', p_upgrade_id
      )
    );
  end if;

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    workspace_id, reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role, 'billing.upgrade.' || p_decision, 'upgrade_request', p_upgrade_id::text,
    v_req.workspace_id, trim(p_reason), true,
    jsonb_build_object(
      'planKey', v_req.plan_key,
      'decision', p_decision,
      'appliedPlan', p_apply_workspace_plan,
      'resultingGrantSource', v_grant_source
    ),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('upgrade', to_jsonb(v_updated));
end;
$$;

create or replace function public.arstar_admin_set_subscription_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_workspace_id uuid,
  p_plan_key text,
  p_payment_status text,
  p_access_grant_source text,
  p_trial_days integer,
  p_custom_policy jsonb,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.brandmind_workspace_subscriptions;
  v_sub public.brandmind_workspace_subscriptions;
  v_account_limit integer := 4;
  v_trial_ends timestamptz := null;
  v_now timestamptz := now();
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;
  if p_plan_key not in ('free', 'pro', 'plus', 'custom', 'reseller', 'legacy') then
    raise exception 'Invalid plan key.' using errcode = '22023';
  end if;
  if p_payment_status not in ('not_configured', 'pending', 'active', 'past_due', 'cancelled', 'free', 'grandfathered', 'trialing', 'admin_granted') then
    raise exception 'Invalid payment status.' using errcode = '22023';
  end if;
  if p_access_grant_source not in ('free_default', 'admin_grant', 'trial', 'verified_payment', 'reseller_manual', 'legacy_grandfather') then
    raise exception 'Invalid access grant source.' using errcode = '22023';
  end if;

  if not exists (select 1 from public.workspaces where id = p_workspace_id) then
    raise exception 'WORKSPACE_NOT_FOUND: Workspace not found.' using errcode = 'P0002';
  end if;

  select * into v_existing
  from public.brandmind_workspace_subscriptions
  where workspace_id = p_workspace_id
  for update;

  if (p_payment_status = 'active' or p_access_grant_source = 'verified_payment')
     and (v_existing.provider_subscription_id is null and v_existing.payment_verified_at is null) then
    raise exception 'PAYMENT_PROOF_REQUIRED: Cannot mark a subscription as paid active without a verified billing provider subscription. Use admin_granted or trialing.'
      using errcode = 'P0001';
  end if;

  select coalesce(p.account_limit, 999) into v_account_limit
  from public.arstar_plans p where p.key = p_plan_key limit 1;

  if p_payment_status = 'trialing' and coalesce(p_trial_days, 0) > 0 then
    v_trial_ends := v_now + make_interval(days => least(greatest(p_trial_days, 1), 365));
  end if;

  insert into public.brandmind_workspace_subscriptions (
    workspace_id, plan_key, account_limit, payment_status, access_grant_source,
    granted_by, grant_reason, trial_ends_at, updated_at
  ) values (
    p_workspace_id, p_plan_key, coalesce(v_account_limit, 999), p_payment_status, p_access_grant_source,
    p_actor_id, trim(p_reason), v_trial_ends, v_now
  )
  on conflict (workspace_id) do update set
    plan_key = excluded.plan_key,
    account_limit = excluded.account_limit,
    payment_status = excluded.payment_status,
    access_grant_source = excluded.access_grant_source,
    granted_by = excluded.granted_by,
    grant_reason = excluded.grant_reason,
    trial_ends_at = excluded.trial_ends_at,
    updated_at = v_now
  returning * into v_sub;

  if p_plan_key = 'custom' and p_custom_policy is not null and jsonb_typeof(p_custom_policy) = 'object' then
    insert into public.arstar_workspace_custom_policies (
      workspace_id, brand_limit, account_limit_per_brand, storage_mb,
      publication_limit, ai_action_limit, approved_by, notes, updated_at
    ) values (
      p_workspace_id,
      nullif((p_custom_policy ->> 'brandLimit')::integer, 0),
      nullif((p_custom_policy ->> 'accountLimitPerBrand')::integer, 0),
      (p_custom_policy ->> 'storageMb')::integer,
      (p_custom_policy ->> 'publicationLimit')::integer,
      (p_custom_policy ->> 'aiActionLimit')::integer,
      p_actor_id,
      trim(p_reason),
      v_now
    )
    on conflict (workspace_id) do update set
      brand_limit = excluded.brand_limit,
      account_limit_per_brand = excluded.account_limit_per_brand,
      storage_mb = excluded.storage_mb,
      publication_limit = excluded.publication_limit,
      ai_action_limit = excluded.ai_action_limit,
      approved_by = excluded.approved_by,
      notes = excluded.notes,
      updated_at = v_now;
  end if;

  insert into public.arstar_grant_audit_log (workspace_id, action, actor_id, details)
  values (
    p_workspace_id,
    'policy_updated',
    p_actor_id,
    jsonb_build_object(
      'planKey', p_plan_key,
      'paymentStatus', p_payment_status,
      'accessGrantSource', p_access_grant_source,
      'trialEndsAt', v_trial_ends,
      'reason', trim(p_reason)
    )
  );

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    workspace_id, reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role, 'billing.subscription.updated', 'workspace_subscription', p_workspace_id::text,
    p_workspace_id, trim(p_reason), true,
    jsonb_build_object(
      'planKey', p_plan_key,
      'paymentStatus', p_payment_status,
      'accessGrantSource', p_access_grant_source,
      'trialEndsAt', v_trial_ends
    ),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('subscription', to_jsonb(v_sub));
end;
$$;

create or replace function public.arstar_admin_grant_extension_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_workspace_id uuid,
  p_extension_key text,
  p_units integer,
  p_days integer,
  p_scope_type text,
  p_target_brand_id uuid,
  p_audit_note text,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_grant public.arstar_extension_grants;
  v_now timestamptz := now();
  v_expires timestamptz;
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;
  if p_units is null or p_units < 1 or p_units > 1000000 then
    raise exception 'Units must be between 1 and 1,000,000.' using errcode = '22023';
  end if;
  v_expires := v_now + make_interval(days => greatest(1, least(coalesce(p_days, 30), 3650)));

  insert into public.arstar_extension_grants (
    workspace_id, extension_key, units, starts_at, expires_at,
    scope_type, target_brand_id, granted_by, grant_reason, audit_note
  ) values (
    p_workspace_id, p_extension_key, p_units, v_now, v_expires,
    coalesce(p_scope_type, 'workspace'),
    case when p_scope_type = 'brand' then p_target_brand_id else null end,
    p_actor_id, trim(p_reason), left(p_audit_note, 300)
  )
  returning * into v_grant;

  insert into public.arstar_grant_audit_log (workspace_id, grant_id, action, actor_id, details)
  values (
    p_workspace_id, v_grant.id, 'granted', p_actor_id,
    jsonb_build_object(
      'extensionKey', p_extension_key,
      'units', p_units,
      'scopeType', v_grant.scope_type,
      'targetBrandId', v_grant.target_brand_id,
      'days', p_days,
      'reason', trim(p_reason)
    )
  );

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    workspace_id, reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role, 'billing.extension.granted', 'extension_grant', v_grant.id::text,
    p_workspace_id, trim(p_reason), true,
    jsonb_build_object('extensionKey', p_extension_key, 'units', p_units, 'scopeType', v_grant.scope_type, 'days', p_days),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('grant', to_jsonb(v_grant));
end;
$$;

create or replace function public.arstar_admin_revoke_extension_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_grant_id uuid,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_grant public.arstar_extension_grants;
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;

  update public.arstar_extension_grants
     set revoked_at = now(),
         audit_note = trim(p_reason)
   where id = p_grant_id
     and revoked_at is null
   returning * into v_grant;

  if not found then
    raise exception 'GRANT_NOT_FOUND: Active extension grant not found.' using errcode = 'P0002';
  end if;

  insert into public.arstar_grant_audit_log (workspace_id, grant_id, action, actor_id, details)
  values (v_grant.workspace_id, v_grant.id, 'revoked', p_actor_id, jsonb_build_object('reason', trim(p_reason)));

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    workspace_id, reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role, 'billing.extension.revoked', 'extension_grant', v_grant.id::text,
    v_grant.workspace_id, trim(p_reason), true,
    jsonb_build_object('extensionKey', v_grant.extension_key, 'units', v_grant.units),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('grant', to_jsonb(v_grant));
end;
$$;

create or replace function public.arstar_admin_resolve_complaint_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_complaint_id uuid,
  p_status text,
  p_resolution_note text,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_complaint public.arstar_billing_complaints;
  v_now timestamptz := now();
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;

  update public.arstar_billing_complaints
     set status = p_status,
         resolved_by = p_actor_id,
         resolution_note = coalesce(nullif(trim(p_resolution_note), ''), trim(p_reason)),
         resolved_at = case when p_status in ('resolved', 'dismissed') then v_now else null end
   where id = p_complaint_id
   returning * into v_complaint;

  if not found then
    raise exception 'COMPLAINT_NOT_FOUND: Billing complaint not found.' using errcode = 'P0002';
  end if;

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    workspace_id, reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role, 'billing.complaint.' || p_status, 'billing_complaint', p_complaint_id::text,
    v_complaint.workspace_id, trim(p_reason), true,
    jsonb_build_object('category', v_complaint.category, 'status', p_status),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('complaint', to_jsonb(v_complaint));
end;
$$;

create or replace function public.arstar_admin_manage_restriction_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_action text,
  p_workspace_id uuid,
  p_restriction_type text,
  p_restriction_id uuid,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.arstar_workspace_restrictions;
  v_now timestamptz := now();
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;

  if p_action = 'apply' then
    insert into public.arstar_workspace_restrictions (
      workspace_id, restriction_type, reason, created_by, active
    ) values (
      p_workspace_id, p_restriction_type, trim(p_reason), p_actor_id, true
    )
    returning * into v_row;

    insert into public.arstar_admin_audit_logs (
      actor_user_id, actor_role, action, target_type, target_id,
      workspace_id, reason, confirmed, metadata, ip_hash, user_agent
    ) values (
      p_actor_id, p_actor_role, 'workspace.restriction.applied', 'workspace_restriction', v_row.id::text,
      p_workspace_id, trim(p_reason), true,
      jsonb_build_object('restrictionType', p_restriction_type),
      p_ip_hash, left(p_user_agent, 200)
    );
  elsif p_action = 'lift' then
    update public.arstar_workspace_restrictions
       set active = false, lifted_at = v_now, lifted_by = p_actor_id
     where id = p_restriction_id and active = true
     returning * into v_row;

    if not found then
      raise exception 'RESTRICTION_NOT_FOUND: Active restriction not found.' using errcode = 'P0002';
    end if;

    insert into public.arstar_admin_audit_logs (
      actor_user_id, actor_role, action, target_type, target_id,
      workspace_id, reason, confirmed, metadata, ip_hash, user_agent
    ) values (
      p_actor_id, p_actor_role, 'workspace.restriction.lifted', 'workspace_restriction', v_row.id::text,
      v_row.workspace_id, trim(p_reason), true,
      jsonb_build_object('restrictionType', v_row.restriction_type),
      p_ip_hash, left(p_user_agent, 200)
    );
  else
    raise exception 'Unsupported restriction action.' using errcode = '22023';
  end if;

  return jsonb_build_object('restriction', to_jsonb(v_row));
end;
$$;

create or replace function public.arstar_admin_set_platform_admin_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_action text,
  p_target_user_id uuid,
  p_role text,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.arstar_platform_admins;
  v_prev_role text;
  v_now timestamptz := now();
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;

  if p_action = 'revoke' then
    if p_target_user_id = p_actor_id then
      raise exception 'SELF_REVOCATION_FORBIDDEN: Cannot revoke your own platform admin privileges.' using errcode = 'P0001';
    end if;
    select role into v_prev_role from public.arstar_platform_admins where user_id = p_target_user_id;
    update public.arstar_platform_admins
       set status = 'revoked', revoked_at = v_now, updated_at = v_now, reason = trim(p_reason)
     where user_id = p_target_user_id
     returning * into v_admin;
    if not found then
      raise exception 'ADMIN_NOT_FOUND: Platform administrator not found.' using errcode = 'P0002';
    end if;

    insert into public.arstar_admin_audit_logs (
      actor_user_id, actor_role, action, target_type, target_id,
      reason, confirmed, metadata, ip_hash, user_agent
    ) values (
      p_actor_id, p_actor_role, 'admin.role.revoked', 'platform_admin', p_target_user_id::text,
      trim(p_reason), true, jsonb_build_object('previousRole', v_prev_role), p_ip_hash, left(p_user_agent, 200)
    );
  else
    if p_role not in ('super_admin', 'support_agent', 'billing_admin', 'security_auditor', 'read_only_admin') then
      raise exception 'Invalid platform admin role.' using errcode = '22023';
    end if;

    insert into public.arstar_platform_admins (
      user_id, role, status, require_mfa, granted_by, reason, revoked_at, created_at, updated_at
    ) values (
      p_target_user_id, p_role, 'active', true, p_actor_id, trim(p_reason), null, v_now, v_now
    )
    on conflict (user_id) do update set
      role = excluded.role,
      status = 'active',
      require_mfa = true,
      granted_by = excluded.granted_by,
      reason = excluded.reason,
      revoked_at = null,
      updated_at = v_now
    returning * into v_admin;

    insert into public.arstar_admin_audit_logs (
      actor_user_id, actor_role, action, target_type, target_id,
      reason, confirmed, metadata, ip_hash, user_agent
    ) values (
      p_actor_id, p_actor_role, 'admin.role.assigned', 'platform_admin', p_target_user_id::text,
      trim(p_reason), true, jsonb_build_object('role', p_role, 'requireMfa', true), p_ip_hash, left(p_user_agent, 200)
    );
  end if;

  return jsonb_build_object('admin', to_jsonb(v_admin));
end;
$$;

create or replace function public.arstar_admin_update_ticket_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_ticket_id uuid,
  p_status text,
  p_priority text,
  p_assigned_to uuid,
  p_set_assigned boolean,
  p_escalated_to text,
  p_set_escalated boolean,
  p_resolution_summary text,
  p_set_resolution boolean,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.brandmind_support_requests;
  v_updated public.brandmind_support_requests;
  v_now timestamptz := now();
  v_changes jsonb := '[]'::jsonb;
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;

  select * into v_existing from public.brandmind_support_requests where id = p_ticket_id for update;
  if not found then
    raise exception 'TICKET_NOT_FOUND: Support ticket not found.' using errcode = 'P0002';
  end if;

  if p_status is not null and p_status <> v_existing.status then
    insert into public.brandmind_support_events (ticket_id, actor_user_id, actor_type, event_type, from_value, to_value, note)
    values (p_ticket_id, p_actor_id, 'admin', 'status_changed', v_existing.status, p_status, trim(p_reason));
    v_changes := v_changes || jsonb_build_array(jsonb_build_object('eventType', 'status_changed', 'fromVal', v_existing.status, 'toVal', p_status));
  end if;

  if p_priority is not null and p_priority <> v_existing.priority then
    insert into public.brandmind_support_events (ticket_id, actor_user_id, actor_type, event_type, from_value, to_value, note)
    values (p_ticket_id, p_actor_id, 'admin', 'priority_changed', v_existing.priority, p_priority, trim(p_reason));
    v_changes := v_changes || jsonb_build_array(jsonb_build_object('eventType', 'priority_changed', 'fromVal', v_existing.priority, 'toVal', p_priority));
  end if;

  update public.brandmind_support_requests
     set status = coalesce(p_status, status),
         priority = coalesce(p_priority, priority),
         assigned_to = case when p_set_assigned then p_assigned_to else assigned_to end,
         escalated_to = case when p_set_escalated then p_escalated_to else escalated_to end,
         resolution_summary = case when p_set_resolution then p_resolution_summary else resolution_summary end,
         resolved_at = case when coalesce(p_status, status) = 'resolved' and resolved_at is null then v_now else resolved_at end,
         closed_at = case when coalesce(p_status, status) = 'closed' and closed_at is null then v_now else closed_at end,
         updated_at = v_now
   where id = p_ticket_id
   returning * into v_updated;

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    workspace_id, reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role, 'support.ticket.updated', 'support_ticket', p_ticket_id::text,
    v_existing.workspace_id, trim(p_reason), true,
    jsonb_build_object('changes', v_changes, 'ticketNumber', v_existing.ticket_number),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('ticket', to_jsonb(v_updated));
end;
$$;

create or replace function public.arstar_admin_reply_ticket_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_ticket_id uuid,
  p_body text,
  p_is_internal_note boolean,
  p_delivery_status text,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.brandmind_support_requests;
  v_msg public.brandmind_support_messages;
  v_next_status text;
  v_now timestamptz := now();
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;

  select * into v_ticket from public.brandmind_support_requests where id = p_ticket_id for update;
  if not found then
    raise exception 'TICKET_NOT_FOUND: Support ticket not found.' using errcode = 'P0002';
  end if;

  insert into public.brandmind_support_messages (
    ticket_id, author_type, author_user_id, is_internal_note, body, delivery_status
  ) values (
    p_ticket_id, 'admin', p_actor_id, coalesce(p_is_internal_note, false), p_body, p_delivery_status
  )
  returning * into v_msg;

  if not coalesce(p_is_internal_note, false) then
    v_next_status := case when v_ticket.status in ('new', 'in_progress') then 'awaiting_customer' else v_ticket.status end;
    update public.brandmind_support_requests
       set status = v_next_status,
           first_response_at = coalesce(first_response_at, v_now),
           assigned_to = coalesce(assigned_to, p_actor_id),
           updated_at = v_now
     where id = p_ticket_id;
  end if;

  insert into public.brandmind_support_events (ticket_id, actor_user_id, actor_type, event_type, to_value, note)
  values (
    p_ticket_id,
    p_actor_id,
    'admin',
    case when coalesce(p_is_internal_note, false) then 'internal_note_added' else 'admin_replied' end,
    case when coalesce(p_is_internal_note, false) then 'internal' else p_delivery_status end,
    trim(p_reason)
  );

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role,
    action, target_type, target_id,
    workspace_id, reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role,
    case when coalesce(p_is_internal_note, false) then 'support.ticket.internal_note' else 'support.ticket.replied' end,
    'support_ticket', p_ticket_id::text,
    v_ticket.workspace_id, trim(p_reason), true,
    jsonb_build_object('deliveryStatus', p_delivery_status, 'ticketNumber', v_ticket.ticket_number),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('message', to_jsonb(v_msg));
end;
$$;

do $$
declare v_sig text;
begin
  foreach v_sig in array array[
    'public.arstar_admin_review_upgrade_tx(uuid,text,uuid,text,text,boolean,text,text,text)',
    'public.arstar_admin_set_subscription_tx(uuid,text,uuid,text,text,text,integer,jsonb,text,text,text)',
    'public.arstar_admin_grant_extension_tx(uuid,text,uuid,text,integer,integer,text,uuid,text,text,text,text)',
    'public.arstar_admin_revoke_extension_tx(uuid,text,uuid,text,text,text)',
    'public.arstar_admin_resolve_complaint_tx(uuid,text,uuid,text,text,text,text,text)',
    'public.arstar_admin_manage_restriction_tx(uuid,text,text,uuid,text,uuid,text,text,text)',
    'public.arstar_admin_set_platform_admin_tx(uuid,text,text,uuid,text,text,text,text)',
    'public.arstar_admin_update_ticket_tx(uuid,text,uuid,text,text,uuid,boolean,text,boolean,text,boolean,text,text,text)',
    'public.arstar_admin_reply_ticket_tx(uuid,text,uuid,text,boolean,text,text,text,text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_sig);
    execute format('grant execute on function %s to service_role', v_sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Commercial Research Tables, Media Delivery Telemetry & Real-Org Tracking
-- ---------------------------------------------------------------------------
alter table public.workspaces
  add column if not exists is_internal_test boolean not null default false;

alter table public.arstar_user_preferences
  add column if not exists onboarding_skipped_steps text[] not null default '{}',
  add column if not exists first_value_at timestamptz;

create table if not exists public.arstar_storage_transfer_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  asset_id uuid,
  operation text not null check (operation in ('upload', 'download', 'signed_url', 'delete', 'backup_export')),
  bytes_transferred bigint not null default 0 check (bytes_transferred >= 0),
  cache_status text not null default 'unknown' check (cache_status in ('hit', 'miss', 'bypass', 'origin', 'unknown')),
  delivery_channel text not null default 'api_upload' check (delivery_channel in ('public_object', 'signed_url', 'staging', 'backup_manifest', 'api_upload')),
  created_at timestamptz not null default now()
);

create index if not exists arstar_storage_transfer_ws_created_idx
  on public.arstar_storage_transfer_events (workspace_id, created_at desc);
create index if not exists arstar_storage_transfer_brand_idx
  on public.arstar_storage_transfer_events (brand_id) where brand_id is not null;

alter table public.arstar_storage_transfer_events enable row level security;
revoke all on table public.arstar_storage_transfer_events from public, anon, authenticated;
grant select on table public.arstar_storage_transfer_events to authenticated;
grant select, insert, delete on table public.arstar_storage_transfer_events to service_role;

drop policy if exists arstar_storage_transfer_member_read on public.arstar_storage_transfer_events;
create policy arstar_storage_transfer_member_read on public.arstar_storage_transfer_events
  for select to authenticated using (public.is_workspace_member(workspace_id));

create table if not exists public.arstar_storage_package_research (
  key text primary key,
  label text not null,
  storage_gib integer not null check (storage_gib > 0),
  storage_mib integer not null check (storage_mib > 0),
  research_monthly_usd_cents integer not null check (research_monthly_usd_cents >= 0),
  is_research_only boolean not null default true check (is_research_only = true),
  is_active_for_billing boolean not null default false check (is_active_for_billing = false),
  notes text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists arstar_storage_package_research_updated_by_idx
  on public.arstar_storage_package_research (updated_by) where updated_by is not null;

alter table public.arstar_storage_package_research enable row level security;
revoke all on table public.arstar_storage_package_research from public, anon, authenticated;
grant select on table public.arstar_storage_package_research to authenticated;
grant select, insert, update on table public.arstar_storage_package_research to service_role;

drop policy if exists arstar_storage_pkg_research_read on public.arstar_storage_package_research;
create policy arstar_storage_pkg_research_read on public.arstar_storage_package_research
  for select to authenticated using (true);

insert into public.arstar_storage_package_research
  (key, label, storage_gib, storage_mib, research_monthly_usd_cents, is_research_only, is_active_for_billing, notes)
values
  ('storage_1gb',   '1 GB Storage Pack',   1,   1024,   49,   true, false, 'Team B research pricing tier — inactive'),
  ('storage_5gb',   '5 GB Storage Pack',   5,   5120,   149,  true, false, 'Team B research pricing tier — inactive'),
  ('storage_10gb',  '10 GB Storage Pack',  10,  10240,  249,  true, false, 'Team B research pricing tier — inactive'),
  ('storage_25gb',  '25 GB Storage Pack',  25,  25600,  449,  true, false, 'Team B research pricing tier — inactive'),
  ('storage_50gb',  '50 GB Storage Pack',  50,  51200,  699,  true, false, 'Team B research pricing tier — inactive'),
  ('storage_100gb', '100 GB Storage Pack', 100, 102400, 1099, true, false, 'Team B research pricing tier — inactive')
on conflict (key) do update set
  label = excluded.label,
  storage_gib = excluded.storage_gib,
  storage_mib = excluded.storage_mib,
  research_monthly_usd_cents = excluded.research_monthly_usd_cents,
  is_research_only = true,
  is_active_for_billing = false;

create table if not exists public.arstar_media_backup_manifests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  asset_count integer not null default 0 check (asset_count >= 0),
  total_bytes bigint not null default 0 check (total_bytes >= 0),
  sha256_manifest_digest text not null,
  backup_target text not null,
  recovery_verified_at timestamptz,
  verified_by_test boolean not null default false,
  is_synthetic boolean not null default false,
  status text not null check (status in ('recorded', 'verified', 'failed')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists arstar_media_backup_ws_idx on public.arstar_media_backup_manifests (workspace_id, created_at desc);
create index if not exists arstar_media_backup_brand_idx on public.arstar_media_backup_manifests (brand_id) where brand_id is not null;
create index if not exists arstar_media_backup_created_by_idx on public.arstar_media_backup_manifests (created_by) where created_by is not null;

alter table public.arstar_media_backup_manifests enable row level security;
revoke all on table public.arstar_media_backup_manifests from public, anon, authenticated;
grant select on table public.arstar_media_backup_manifests to authenticated;
grant select, insert, update on table public.arstar_media_backup_manifests to service_role;

drop policy if exists arstar_media_backup_member_read on public.arstar_media_backup_manifests;
create policy arstar_media_backup_member_read on public.arstar_media_backup_manifests
  for select to authenticated using (public.is_workspace_member(workspace_id));

create or replace function public.arstar_admin_upsert_storage_research_tx(
  p_actor_id uuid,
  p_actor_role text,
  p_key text,
  p_research_monthly_usd_cents integer,
  p_notes text,
  p_reason text,
  p_ip_hash text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pkg public.arstar_storage_package_research;
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Audit reason must be at least 3 characters.' using errcode = '22023';
  end if;
  if p_research_monthly_usd_cents is null or p_research_monthly_usd_cents < 0 or p_research_monthly_usd_cents > 1000000 then
    raise exception 'Invalid research price in USD cents.' using errcode = '22023';
  end if;

  update public.arstar_storage_package_research
     set research_monthly_usd_cents = p_research_monthly_usd_cents,
         notes = coalesce(nullif(trim(p_notes), ''), notes),
         updated_by = p_actor_id,
         updated_at = now()
   where key = p_key
   returning * into v_pkg;

  if not found then
    raise exception 'RESEARCH_PACKAGE_NOT_FOUND: Research storage package not found.' using errcode = 'P0002';
  end if;

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role, 'billing.storage_research.updated', 'storage_package_research', p_key,
    trim(p_reason), true,
    jsonb_build_object('researchMonthlyUsdCents', p_research_monthly_usd_cents, 'isResearchOnly', true, 'isActiveForBilling', false),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('package', to_jsonb(v_pkg));
end;
$$;

revoke all on function public.arstar_admin_upsert_storage_research_tx(uuid,text,text,integer,text,text,text,text) from public, anon, authenticated;
grant execute on function public.arstar_admin_upsert_storage_research_tx(uuid,text,text,integer,text,text,text,text) to service_role;

-- Defense-in-depth privilege sweep
do $$
declare rec record;
begin
  for rec in
    select quote_ident(n.nspname) || '.' || quote_ident(c.relname) as fqname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    begin
      execute format('revoke truncate, trigger, references on table %s from anon, authenticated', rec.fqname);
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
