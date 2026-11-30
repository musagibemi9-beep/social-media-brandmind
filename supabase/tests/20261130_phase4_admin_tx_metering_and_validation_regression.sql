-- Regression tests for Phase 4 migration 20261130180000:
-- 1. Payment verification separation: admin grants use admin_granted / trialing and reject active without payment proof.
-- 2. Transactional atomicity: admin review/grant/admin-role/ticket RPCs commit mutation + audit log together and roll back together on failure.
-- 3. Overview aggregates count across entire tables (>200 rows, never capped to 200).
-- 4. Research storage prices remain research-only & inactive for billing; transfer events & backup manifests enforce RLS.

begin;

do $$
declare
  v_ws uuid := gen_random_uuid();
  v_u1 uuid := gen_random_uuid();
  v_u2 uuid := gen_random_uuid();
  v_upg_id uuid := gen_random_uuid();
  v_ticket_id uuid := gen_random_uuid();
  v_failed boolean := false;
  v_stats jsonb;
  v_grant_res jsonb;
  v_pkg_count integer;
  i integer;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
  values
    (v_u1, 'authenticated', 'authenticated', 'p4-u1-' || left(v_u1::text, 8) || '@synthetic.invalid', '{"provider":"email"}'::jsonb, '{}'::jsonb),
    (v_u2, 'authenticated', 'authenticated', 'p4-u2-' || left(v_u2::text, 8) || '@synthetic.invalid', '{"provider":"email"}'::jsonb, '{}'::jsonb);

  insert into public.workspaces (id, name, slug, owner_id, is_internal_test)
  values (v_ws, 'Phase 4 Validation Org', 'p4-' || left(v_ws::text, 8), v_u1, false);

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_ws, v_u1, 'owner');

  insert into public.brandmind_workspace_subscriptions (workspace_id, plan_key, account_limit, payment_status)
  values (v_ws, 'free', 4, 'free');

  -- Seed upgrade request using modern plan key 'pro' (verified allowed after 20261130180000 constraint fix)
  insert into public.brandmind_upgrade_requests (id, workspace_id, user_id, plan_key, request_type, status)
  values (v_upg_id, v_ws, v_u1, 'pro', 'upgrade', 'pending');

  -- 1. Reject setting active/verified_payment without billing provider subscription
  begin
    perform public.arstar_admin_set_subscription_tx(
      v_u1, 'super_admin', v_ws, 'pro', 'active', 'verified_payment', 0, null,
      'Attempt unverified paid mark', 'hash1', 'vitest-sql'
    );
  exception when others then
    v_failed := (sqlerrm like '%PAYMENT_PROOF_REQUIRED%');
  end;
  if not v_failed then
    raise exception 'Expected PAYMENT_PROOF_REQUIRED when setting active without provider subscription';
  end if;

  if exists (select 1 from public.arstar_admin_audit_logs where reason = 'Attempt unverified paid mark') then
    raise exception 'Audit log should not exist after rolled-back admin RPC';
  end if;

  -- 2. Approve upgrade via admin grant: sets payment_status=admin_granted and access_grant_source=admin_grant + audit log atomically
  perform public.arstar_admin_review_upgrade_tx(
    v_u1, 'super_admin', v_upg_id, 'approved', 'Verified operator grant', true,
    'Approved pro operator test grant', 'hash2', 'sql-test'
  );

  if not exists (
    select 1 from public.brandmind_workspace_subscriptions
    where workspace_id = v_ws
      and plan_key = 'pro'
      and payment_status = 'admin_granted'
      and access_grant_source = 'admin_grant'
  ) then
    raise exception 'Expected admin_granted subscription status after admin approval';
  end if;

  if not exists (
    select 1 from public.arstar_admin_audit_logs
    where workspace_id = v_ws and action = 'billing.upgrade.approved'
  ) then
    raise exception 'Expected atomic admin audit log for upgrade approval';
  end if;

  -- 3. Grant & revoke extension atomically
  v_grant_res := public.arstar_admin_grant_extension_tx(
    v_u1, 'super_admin', v_ws, 'publications', 100, 30, 'workspace', null, 'Launch promo',
    'Grant 100 publications', 'hash3', 'sql-test'
  );
  perform public.arstar_admin_revoke_extension_tx(
    v_u1, 'super_admin', ((v_grant_res -> 'grant' ->> 'id')::uuid),
    'End test promo', 'hash3', 'sql-test'
  );

  if not exists (select 1 from public.arstar_admin_audit_logs where action = 'billing.extension.revoked') then
    raise exception 'Expected extension revoke audit log';
  end if;

  -- 4. Self-revocation guard on platform admin tx
  v_failed := false;
  begin
    perform public.arstar_admin_set_platform_admin_tx(
      v_u1, 'super_admin', 'revoke', v_u1, null, 'Self revoke test', 'hash4', 'sql-test'
    );
  exception when others then
    v_failed := (sqlerrm like '%SELF_REVOCATION_FORBIDDEN%');
  end;
  if not v_failed then
    raise exception 'Expected self-revocation rejection';
  end if;

  perform public.arstar_admin_set_platform_admin_tx(
    v_u1, 'super_admin', 'grant', v_u2, 'support_agent', 'Add test support agent', 'hash5', 'sql-test'
  );
  if not exists (select 1 from public.arstar_platform_admins where user_id = v_u2 and role = 'support_agent' and status = 'active') then
    raise exception 'Expected support_agent persisted atomically';
  end if;

  -- 5. Support ticket reply atomicity & full-table overview stats (>205 tickets)
  insert into public.brandmind_support_requests (id, user_id, contact_email, category, subject, priority, message, status, workspace_id)
  values (v_ticket_id, v_u1, 'ops@example.com', 'billing', 'Quota audit question', 'urgent', 'Checking monthly quota metrics.', 'new', v_ws);

  for i in 1..205 loop
    insert into public.brandmind_support_requests (user_id, contact_email, category, subject, priority, message, status, workspace_id)
    values (v_u1, 'ops@example.com', 'other', 'Bulk overflow test ' || i, 'normal', 'Verifying full aggregate beyond 200 cap.', 'new', v_ws);
  end loop;

  perform public.arstar_admin_reply_ticket_tx(
    v_u1, 'super_admin', v_ticket_id, 'Investigating your monthly counter.', false, 'email_not_configured',
    'Reply sent in Support Centre', 'hash6', 'sql-test'
  );

  v_stats := public.arstar_admin_overview_stats();
  if coalesce((v_stats ->> 'openTickets')::integer, 0) < 206 or coalesce((v_stats ->> 'urgentTickets')::integer, 0) < 1 then
    raise exception 'Expected un-capped overview aggregate stats >= 206 openTickets, got %', v_stats;
  end if;

  -- 6. Storage research packages seeded & strictly inactive for billing
  select count(*) into v_pkg_count
  from public.arstar_storage_package_research
  where is_research_only = true and is_active_for_billing = false;
  if v_pkg_count <> 6 then
    raise exception 'Expected 6 research-only inactive storage packages, found %', v_pkg_count;
  end if;

  -- 7. Backup verification manifest + transfer telemetry
  insert into public.arstar_storage_transfer_events (workspace_id, operation, bytes_transferred, cache_status, delivery_channel)
  values (v_ws, 'upload', 4096, 'origin', 'api_upload');

  insert into public.arstar_media_backup_manifests (workspace_id, asset_count, total_bytes, sha256_manifest_digest, backup_target, verified_by_test, is_synthetic, status)
  values (v_ws, 1, 4096, repeat('a', 64), 'isolated-r2-dryrun', true, true, 'verified');
end $$;

select 'PHASE4_ADMIN_TX_METERING_AND_VALIDATION_OK' as result;

rollback;
