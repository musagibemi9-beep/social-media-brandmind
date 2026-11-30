-- Rollback for 20261130180000_phase4_admin_mfa_tx_usage_and_business_validation.sql

drop function if exists public.arstar_admin_upsert_storage_research_tx(uuid,text,text,integer,text,text,text,text);
drop function if exists public.arstar_admin_reply_ticket_tx(uuid,text,uuid,text,boolean,text,text,text,text);
drop function if exists public.arstar_admin_update_ticket_tx(uuid,text,uuid,text,text,uuid,boolean,text,boolean,text,boolean,text,text,text);
drop function if exists public.arstar_admin_set_platform_admin_tx(uuid,text,text,uuid,text,text,text,text);
drop function if exists public.arstar_admin_manage_restriction_tx(uuid,text,text,uuid,text,uuid,text,text,text);
drop function if exists public.arstar_admin_resolve_complaint_tx(uuid,text,uuid,text,text,text,text,text);
drop function if exists public.arstar_admin_revoke_extension_tx(uuid,text,uuid,text,text,text);
drop function if exists public.arstar_admin_grant_extension_tx(uuid,text,uuid,text,integer,integer,text,uuid,text,text,text,text);
drop function if exists public.arstar_admin_set_subscription_tx(uuid,text,uuid,text,text,text,integer,jsonb,text,text,text);
drop function if exists public.arstar_admin_review_upgrade_tx(uuid,text,uuid,text,text,boolean,text,text,text);
drop function if exists public.arstar_admin_overview_stats();

drop table if exists public.arstar_media_backup_manifests cascade;
drop table if exists public.arstar_storage_package_research cascade;
drop table if exists public.arstar_storage_transfer_events cascade;

alter table public.arstar_user_preferences
  drop column if exists first_value_at,
  drop column if exists onboarding_skipped_steps;

alter table public.workspaces
  drop column if exists is_internal_test;

update public.brandmind_upgrade_requests
   set plan_key = case
     when plan_key = 'pro' then 'creator'
     when plan_key in ('plus', 'custom', 'reseller') then 'studio'
     else plan_key
   end
 where plan_key not in ('creator', 'studio');

alter table public.brandmind_upgrade_requests
  drop constraint if exists brandmind_upgrade_requests_plan_key_check;
alter table public.brandmind_upgrade_requests
  add constraint brandmind_upgrade_requests_plan_key_check
  check (plan_key in ('creator', 'studio'));

update public.brandmind_workspace_subscriptions
   set payment_status = 'not_configured'
 where payment_status = 'admin_granted';

alter table public.brandmind_workspace_subscriptions
  drop constraint if exists brandmind_workspace_subscriptions_payment_status_check;
alter table public.brandmind_workspace_subscriptions
  add constraint brandmind_workspace_subscriptions_payment_status_check
  check (payment_status = any (array['not_configured','pending','active','past_due','cancelled','free','grandfathered','trialing']));

alter table public.brandmind_workspace_subscriptions
  drop column if exists payment_verified_at,
  drop column if exists grant_reason,
  drop column if exists granted_by,
  drop column if exists access_grant_source;

-- Restore 20261130122212 arstar_plan_for definition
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
