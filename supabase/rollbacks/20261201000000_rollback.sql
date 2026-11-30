-- Rollback for 20261201000000_phase5_billing_requests_and_workflow_integrity.sql

drop index if exists public.brandmind_upgrade_requests_pending_target_uidx;

alter table public.brandmind_support_requests
  drop column if exists first_admin_read_at,
  drop column if exists assigned_to_email;

alter table public.brandmind_upgrade_requests
  drop column if exists progress_stage,
  drop column if exists current_plan_key,
  drop column if exists request_key;

delete from public.brandmind_upgrade_requests a
 using public.brandmind_upgrade_requests b
 where a.workspace_id = b.workspace_id
   and a.user_id = b.user_id
   and a.plan_key = b.plan_key
   and a.ctid < b.ctid;

alter table public.brandmind_upgrade_requests
  drop constraint if exists brandmind_upgrade_requests_plan_key_check;

update public.brandmind_upgrade_requests
   set plan_key = 'pro'
 where plan_key not in ('creator', 'studio', 'pro', 'plus', 'custom', 'reseller');

alter table public.brandmind_upgrade_requests
  add constraint brandmind_upgrade_requests_plan_key_check
  check (plan_key in ('creator', 'studio', 'pro', 'plus', 'custom', 'reseller'));

alter table public.brandmind_upgrade_requests
  drop constraint if exists brandmind_upgrade_requests_workspace_id_user_id_plan_key_key;

alter table public.brandmind_upgrade_requests
  add constraint brandmind_upgrade_requests_workspace_id_user_id_plan_key_key
  unique (workspace_id, user_id, plan_key);

-- Restore Phase 4 version of arstar_admin_review_upgrade_tx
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
