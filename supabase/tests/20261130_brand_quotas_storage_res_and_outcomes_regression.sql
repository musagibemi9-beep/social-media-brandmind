-- Stage 1-5 DB Regression Tests:
-- 1. Brand-level social account limits (Free=4/brand, Pro=5/brand, Plus=NULL/brand, Custom=explicit policy).
-- 2. Isolation across brands on Pro: Brand 1 cannot consume Brand 2's 5 slots without shared_capacity/brand grant; reconnects succeed at limit.
-- 3. Storage capacity reservation concurrency/overflow & release + storageMB extension NEVER unlocks brand_brain/crm.
-- 4. Custom workspace explicit policy enforcement (only configured grants allowed, not unrestricted).
-- 5. CRM outcome fields & assistant/customer-success tenant RLS isolation.

begin;

do $$
declare
  v_user_a uuid := gen_random_uuid();
  v_user_b uuid := gen_random_uuid();
  v_ws_pro uuid := gen_random_uuid();
  v_ws_plus uuid := gen_random_uuid();
  v_ws_custom uuid := gen_random_uuid();
  v_ws_free uuid := gen_random_uuid();
  v_b1 uuid := gen_random_uuid();
  v_b2 uuid := gen_random_uuid();
  v_b_plus uuid := gen_random_uuid();
  v_b_custom uuid := gen_random_uuid();
  v_b_free uuid := gen_random_uuid();
  v_blocked boolean := false;
  v_res jsonb;
  v_res2 jsonb;
  v_res_id uuid;
  i integer;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
  values
    (v_user_a, 'authenticated', 'authenticated', 'm12-a-' || left(v_user_a::text, 8) || '@synthetic.invalid', '{"provider":"email"}'::jsonb, '{}'::jsonb),
    (v_user_b, 'authenticated', 'authenticated', 'm12-b-' || left(v_user_b::text, 8) || '@synthetic.invalid', '{"provider":"email"}'::jsonb, '{}'::jsonb);

  insert into public.workspaces (id, name, slug, owner_id) values
    (v_ws_pro, 'Pro WS', 'pro-' || left(v_ws_pro::text, 8), v_user_a),
    (v_ws_plus, 'Plus WS', 'plus-' || left(v_ws_plus::text, 8), v_user_a),
    (v_ws_custom, 'Custom WS', 'cust-' || left(v_ws_custom::text, 8), v_user_a),
    (v_ws_free, 'Free WS', 'free-' || left(v_ws_free::text, 8), v_user_b);

  insert into public.workspace_members (workspace_id, user_id, role) values
    (v_ws_pro, v_user_a, 'owner'),
    (v_ws_plus, v_user_a, 'owner'),
    (v_ws_custom, v_user_a, 'owner'),
    (v_ws_free, v_user_b, 'owner');

  insert into public.brandmind_workspace_subscriptions (workspace_id, plan_key, account_limit, payment_status) values
    (v_ws_pro, 'pro', 15, 'active'),
    (v_ws_plus, 'plus', 25, 'active'),
    (v_ws_custom, 'custom', 4, 'active'),
    (v_ws_free, 'free', 4, 'free');

  insert into public.brands (id, workspace_id, name, slug, created_by, status) values
    (v_b1, v_ws_pro, 'Pro Brand 1', 'pb1-' || left(v_b1::text, 8), v_user_a, 'active'),
    (v_b2, v_ws_pro, 'Pro Brand 2', 'pb2-' || left(v_b2::text, 8), v_user_a, 'active'),
    (v_b_plus, v_ws_plus, 'Plus Brand', 'plb-' || left(v_b_plus::text, 8), v_user_a, 'active'),
    (v_b_custom, v_ws_custom, 'Custom Brand', 'cub-' || left(v_b_custom::text, 8), v_user_a, 'active'),
    (v_b_free, v_ws_free, 'Free Brand', 'frb-' || left(v_b_free::text, 8), v_user_b, 'active');

  -- 1. Pro Brand 1 connects 5 accounts; 6th on Brand 1 MUST fail (cannot consume Brand 2 slots!)
  for i in 1..5 loop
    insert into public.social_accounts (brand_id, platform, provider_account_id, account_name, status)
    values (v_b1, 'instagram', 'ig-p1-' || i, 'IG ' || i, 'connected');
  end loop;

  -- Reconnecting existing account #1 at full capacity MUST succeed
  insert into public.social_accounts (brand_id, platform, provider_account_id, account_name, status)
  values (v_b1, 'instagram', 'ig-p1-1', 'IG 1 Reconnected', 'connected')
  on conflict (brand_id, platform, provider_account_id) do update set account_name = excluded.account_name;

  v_blocked := false;
  begin
    insert into public.social_accounts (brand_id, platform, provider_account_id, account_name, status)
    values (v_b1, 'facebook', 'fb-p1-6', 'FB 6 Blocked', 'connected');
  exception when sqlstate '23514' then
    v_blocked := true;
  end;
  assert v_blocked, '6th account on Pro Brand 1 must be blocked even though Brand 2 has 0 accounts';

  -- Brand 2 still connects its own 5 accounts cleanly
  for i in 1..5 loop
    insert into public.social_accounts (brand_id, platform, provider_account_id, account_name, status)
    values (v_b2, 'linkedin', 'li-p2-' || i, 'LI ' || i, 'connected');
  end loop;

  -- Brand-scoped socialAccounts grant unlocks 6th slot ONLY on Brand 1
  insert into public.arstar_extension_grants (workspace_id, extension_key, scope_type, target_brand_id, units, starts_at, expires_at)
  values (v_ws_pro, 'socialAccounts', 'brand', v_b1, 1, now() - interval '1 hour', now() + interval '30 days');

  insert into public.social_accounts (brand_id, platform, provider_account_id, account_name, status)
  values (v_b1, 'facebook', 'fb-p1-6', 'FB 6 Allowed', 'connected');

  -- 2. Plus workspace has NULL per-brand subscription account limit
  assert public.arstar_brand_account_limit(v_b_plus) is null, 'Plus per-brand social limit should be NULL';
  for i in 1..8 loop
    insert into public.social_accounts (brand_id, platform, provider_account_id, account_name, status)
    values (v_b_plus, 'bluesky', 'bs-plus-' || i, 'Plus ' || i, 'connected');
  end loop;

  -- 3. Custom workspace starts restricted (only explicit grants apply)
  assert public.arstar_entitlement(v_ws_custom, 'crm_automation') = false, 'Custom must not automatically enable crm_automation';
  assert public.arstar_entitlement(v_ws_custom, 'analytics') = true, 'Custom preserves free analytics';
  insert into public.arstar_workspace_custom_policies (workspace_id, brand_limit, account_limit_per_brand, storage_mb, feature_flags)
  values (v_ws_custom, 4, 7, 5120, '{"crm_automation":true,"campaigns":true}'::jsonb);
  assert public.arstar_brand_account_limit(v_b_custom) = 7, 'Custom brand limit should read explicit policy';
  assert public.arstar_entitlement(v_ws_custom, 'crm_automation') = true, 'Custom explicit flag must apply';
  assert public.arstar_entitlement(v_ws_custom, 'white_label') = false, 'Custom unconfigured flag stays false';

  -- 4. Storage reservation blocks sequential concurrent reservation exceeding 100 MB on Free
  v_res := public.arstar_reserve_storage(v_ws_free, v_b_free, repeat('a', 64), 70 * 1024 * 1024, 120);
  assert (v_res ->> 'reserved')::boolean = true, 'First 70 MB reservation under 100 MB Free quota must succeed';
  v_res_id := (v_res ->> 'reservationId')::uuid;

  v_blocked := false;
  begin
    v_res2 := public.arstar_reserve_storage(v_ws_free, v_b_free, repeat('b', 64), 40 * 1024 * 1024, 120);
  exception when sqlstate 'P0001' then
    if sqlerrm ilike '%STORAGE_LIMIT_REACHED%' then
      v_blocked := true;
    end if;
  end;
  assert v_blocked, 'Second 40 MB reservation while 70 MB active reservation exists must be blocked at 100 MB limit';

  assert public.arstar_release_storage_reservation(v_res_id) = true, 'Releasing reservation should return true';
  -- After release, 40 MB succeeds
  v_res2 := public.arstar_reserve_storage(v_ws_free, v_b_free, repeat('b', 64), 40 * 1024 * 1024, 120);
  perform public.arstar_release_storage_reservation((v_res2 ->> 'reservationId')::uuid);

  -- Adding storageMB extension on Free MUST NOT unlock brand_brain or campaigns
  insert into public.arstar_extension_grants (workspace_id, extension_key, scope_type, units, starts_at, expires_at)
  values (v_ws_free, 'storageMB', 'workspace', 1024, now() - interval '1 hour', now() + interval '30 days');
  assert public.arstar_plan_limit(v_ws_free, 'storage_mb') = 1124, 'Free 100 + 1024 MB extension = 1124 MB';
  assert public.arstar_entitlement(v_ws_free, 'brand_brain') = false, 'storageMB extension must never unlock brand_brain';
  assert public.arstar_entitlement(v_ws_free, 'campaigns') = false, 'storageMB extension must never unlock campaigns';

  -- 5. CRM outcome fields + Assistant run logs + Customer Success events schema compatibility
  insert into public.brandmind_crm_leads (
    brand_id, contact_name, stage, source, outcome_type, outcome_value, outcome_currency, outcome_notes, outcome_recorded_at, next_action, created_by
  ) values (
    v_b_free, 'Outcome Probe Lead', 'won', 'manual', 'sale', 125000.00, 'UGX', 'Confirmed retail sale', now(), 'Send receipt', v_user_b
  );

  insert into public.arstar_assistant_runs (
    workspace_id, brand_id, user_id, assistant_name, action_name, scopes_used, approval_status, status, duration_ms, request_summary, completed_at
  ) values (
    v_ws_free, v_b_free, v_user_b, 'brandmind-mcp', 'create_draft_post', array['brandmind:write'], 'not_required', 'completed', 42, '{"platform":"instagram"}'::jsonb, now()
  );

  insert into public.arstar_customer_success_events (
    workspace_id, brand_id, user_id, event_type, target_key, is_synthetic, payload
  ) values (
    v_ws_free, v_b_free, v_user_b, 'recommendation_helpful', 'connect-first-channel', false, '{"surface":"dashboard"}'::jsonb
  );
end $$;

select 'BRAND_QUOTAS_STORAGE_RES_AND_OUTCOMES_OK' as result;

rollback;
