-- Follow-up to Phase 5; do not reapply the already deployed original migration.
-- Browser roles can read their own requests using existing RLS; only the server can write.
revoke insert, update, delete on public.brandmind_upgrade_requests from public, anon, authenticated;
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into cols from information_schema.columns where table_schema='public' and table_name='brandmind_upgrade_requests';
  execute format('revoke insert (%s), update (%s) on public.brandmind_upgrade_requests from public, anon, authenticated', cols, cols);
end $$;
grant select, insert, update on public.brandmind_upgrade_requests to service_role;
alter table public.brandmind_upgrade_requests drop constraint if exists brandmind_upgrade_requests_plan_key_check;
alter table public.brandmind_upgrade_requests add constraint brandmind_upgrade_requests_plan_key_check
check (plan_key in ('free','creator','studio','pro','plus','custom','reseller','legacy'));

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
  v_ext_key text;
  v_ext_units integer := 1;
  v_ext_days integer := 30;
  v_progress text;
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

  -- The row lock serializes all reviewers. Fulfilment cannot be reopened.
  if v_req.progress_stage = 'fulfilled' then
    if v_req.status = p_decision and p_apply_workspace_plan then
      return jsonb_build_object('upgrade', to_jsonb(v_req));
    end if;
    raise exception 'UPGRADE_ALREADY_REVIEWED: fulfilled request cannot be changed.' using errcode = '22023';
  end if;
  if v_req.status in ('rejected', 'expired') then
    if v_req.status = p_decision and not p_apply_workspace_plan then
      return jsonb_build_object('upgrade', to_jsonb(v_req));
    end if;
    raise exception 'UPGRADE_ALREADY_REVIEWED: closed request cannot be changed.' using errcode = '22023';
  end if;
  -- Validate old as well as new requests before granting resources.
  if p_apply_workspace_plan and p_decision in ('approved','test_granted') then
    if v_req.request_type = 'storage_package' then
      v_ext_units := case v_req.request_key
        when 'storage_1gb' then 1024 when 'storage_5gb' then 5120
        when 'storage_10gb' then 10240 when 'storage_25gb' then 25600
        when 'storage_50gb' then 51200 when 'storage_100gb' then 102400 else null end;
      if v_ext_units is null or v_req.requested_units is distinct from v_ext_units then
        raise exception 'Invalid storage package or quantity.' using errcode = '22023';
      end if;
    elsif v_req.request_type = 'extension' then
      v_ext_units := case v_req.request_key
        when 'ext_brands' then 2 when 'ext_social_accounts' then 5
        when 'ext_publications' then 150 when 'ext_team_members' then 3
        when 'ext_ai_actions' then 200 when 'ext_campaigns' then 5
        when 'ext_recurring_workflows' then 5 when 'ext_bulk_design' then 1
        when 'ext_crm' then 1 when 'ext_conversion_analytics' then 1 else null end;
      if v_ext_units is null or v_req.requested_units is distinct from v_ext_units then
        raise exception 'Invalid add-on or quantity.' using errcode = '22023';
      end if;
    elsif v_req.request_type not in ('upgrade','custom_plan','trial') or v_req.plan_key not in ('pro','plus','custom','creator','studio') then
      raise exception 'Invalid plan request.' using errcode = '22023';
    end if;
  end if;

  v_progress := case
    when p_decision in ('approved', 'test_granted') and p_apply_workspace_plan then 'fulfilled'
    when p_decision in ('approved', 'test_granted') then 'approved'
    when p_decision = 'deferred' then 'under_review'
    when p_decision = 'rejected' then 'rejected'
    when p_decision = 'expired' then 'cancelled'
    else 'submitted'
  end;

  update public.brandmind_upgrade_requests
     set status = p_decision,
         progress_stage = v_progress,
         reviewed_by = p_actor_id,
         reviewed_at = v_now,
         review_note = coalesce(nullif(trim(p_review_note), ''), trim(p_reason)),
         updated_at = v_now
   where id = p_upgrade_id
   returning * into v_updated;

  if p_apply_workspace_plan and p_decision in ('approved', 'test_granted') then
    if v_req.request_type in ('storage_package', 'extension') then
      v_ext_days := case when p_decision = 'test_granted' then 14 else 30 end;
      if v_req.request_type = 'storage_package' then
        v_ext_key := 'storageMB';
        v_ext_units := coalesce(
          v_req.requested_units,
          case coalesce(v_req.request_key, '')
            when 'storage_1gb' then 1024
            when 'storage_5gb' then 5120
            when 'storage_10gb' then 10240
            when 'storage_25gb' then 25600
            when 'storage_50gb' then 51200
            when 'storage_100gb' then 102400
            else 1024
          end
        );
      else
        v_ext_key := case coalesce(v_req.request_key, '')
          when 'ext_brands' then 'brands'
          when 'ext_social_accounts' then 'socialAccounts'
          when 'ext_publications' then 'publications'
          when 'ext_team_members' then 'teamMembers'
          when 'ext_ai_actions' then 'aiActions'
          when 'ext_campaigns' then 'campaigns'
          when 'ext_recurring_workflows' then 'recurringWorkflows'
          when 'ext_bulk_design' then 'bulkDesign'
          when 'ext_crm' then 'crm'
          when 'ext_conversion_analytics' then 'conversionAnalytics'
          else coalesce(nullif(v_req.request_key, ''), 'aiActions')
        end;
        v_ext_units := greatest(1, coalesce(v_req.requested_units, 1));
      end if;

      insert into public.arstar_extension_grants (
        workspace_id, extension_key, units, starts_at, expires_at,
        scope_type, granted_by, audit_note, renewal_status
      ) values (
        v_req.workspace_id, v_ext_key, v_ext_units, v_now,
        v_now + make_interval(days => v_ext_days),
        'workspace', p_actor_id, trim(p_reason), 'manual'
      );

      insert into public.arstar_grant_audit_log (workspace_id, action, actor_id, details)
      values (
        v_req.workspace_id,
        'granted',
        p_actor_id,
        jsonb_build_object(
          'requestType', v_req.request_type,
          'requestKey', v_req.request_key,
          'extensionKey', v_ext_key,
          'units', v_ext_units,
          'days', v_ext_days,
          'retainedPrimaryPlan', coalesce(v_req.current_plan_key, v_req.plan_key),
          'reason', trim(p_reason),
          'upgradeId', p_upgrade_id
        )
      );
    else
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
  end if;

  insert into public.arstar_admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    workspace_id, reason, confirmed, metadata, ip_hash, user_agent
  ) values (
    p_actor_id, p_actor_role, 'billing.upgrade.' || p_decision, 'upgrade_request', p_upgrade_id::text,
    v_req.workspace_id, trim(p_reason), true,
    jsonb_build_object(
      'planKey', v_req.plan_key,
      'requestType', v_req.request_type,
      'requestKey', v_req.request_key,
      'decision', p_decision,
      'appliedPlan', p_apply_workspace_plan,
      'resultingGrantSource', v_grant_source
    ),
    p_ip_hash, left(p_user_agent, 200)
  );

  return jsonb_build_object('upgrade', to_jsonb(v_updated));
end;
$$;

revoke execute on function public.arstar_admin_review_upgrade_tx(uuid,text,uuid,text,text,boolean,text,text,text) from public, anon, authenticated;
grant execute on function public.arstar_admin_review_upgrade_tx(uuid,text,uuid,text,text,boolean,text,text,text) to service_role;
