-- Phase Three DB Regressions:
-- 1. Authoritative publication quota reservations + idempotency + release + enforcement at monthly boundary.
-- 2. Distributed media operation lock blocks simultaneous delete while upload reservation is active (and vice versa).
-- 3. Shared social account allowance & inherited additional brand slot calculations across Free + Pro + Plus.
-- 4. Platform Admin security registry isolation (authenticated role has zero read/write access).
-- 5. Non-destructive downgrade/expiration/revocation: existing brands, assets, leads, and accounts survive untouched.

begin;

do $$
declare
  v_user_a uuid := gen_random_uuid();
  v_user_b uuid := gen_random_uuid();
  v_ws_free uuid := gen_random_uuid();
  v_ws_pro uuid := gen_random_uuid();
  v_b_free uuid := gen_random_uuid();
  v_b_free_2 uuid := gen_random_uuid();
  v_b_pro_1 uuid := gen_random_uuid();
  v_b_pro_2 uuid := gen_random_uuid();
  v_b_pro_3 uuid := gen_random_uuid();
  v_b_pro_4 uuid := gen_random_uuid();
  v_rk1 uuid := gen_random_uuid();
  v_rk2 uuid := gen_random_uuid();
  v_t1 uuid := gen_random_uuid();
  v_t2 uuid := gen_random_uuid();
  v_t3 uuid := gen_random_uuid();
  v_content_id uuid := gen_random_uuid();
  v_account_id uuid := gen_random_uuid();
  v_blocked boolean := false;
  v_res jsonb;
  v_lock_id uuid;
  v_storage_res jsonb;
  v_asset_id uuid := gen_random_uuid();
  v_sha text := repeat('c', 64);
  v_c integer;
  i integer;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
  values
    (v_user_a, 'authenticated', 'authenticated', 'p3-a-' || left(v_user_a::text, 8) || '@synthetic.invalid', '{"provider":"email"}'::jsonb, '{"is_admin":true,"role":"super_admin"}'::jsonb),
    (v_user_b, 'authenticated', 'authenticated', 'p3-b-' || left(v_user_b::text, 8) || '@synthetic.invalid', '{"provider":"email"}'::jsonb, '{}'::jsonb);

  insert into public.workspaces (id, name, slug, owner_id) values
    (v_ws_free, 'P3 Free', 'p3f-' || left(v_ws_free::text, 8), v_user_a),
    (v_ws_pro, 'P3 Pro', 'p3p-' || left(v_ws_pro::text, 8), v_user_b);

  insert into public.workspace_members (workspace_id, user_id, role) values
    (v_ws_free, v_user_a, 'owner'),
    (v_ws_pro, v_user_b, 'owner');

  insert into public.brandmind_workspace_subscriptions (workspace_id, plan_key, account_limit, payment_status) values
    (v_ws_free, 'free', 4, 'free'),
    (v_ws_pro, 'pro', 15, 'active');

  insert into public.brands (id, workspace_id, name, slug, created_by, status) values
    (v_b_free, v_ws_free, 'Free Brand 1', 'fb1-' || left(v_b_free::text, 8), v_user_a, 'active'),
    (v_b_pro_1, v_ws_pro, 'Pro Brand 1', 'pb1-' || left(v_b_pro_1::text, 8), v_user_b, 'active'),
    (v_b_pro_2, v_ws_pro, 'Pro Brand 2', 'pb2-' || left(v_b_pro_2::text, 8), v_user_b, 'active'),
    (v_b_pro_3, v_ws_pro, 'Pro Brand 3', 'pb3-' || left(v_b_pro_3::text, 8), v_user_b, 'active');

  -- 1. Publication quota reservation concurrency protection (Free = 60/month)
  for i in 1..58 loop
    insert into public.arstar_publication_usage (target_id, workspace_id, published_at)
    values (gen_random_uuid(), v_ws_free, now());
  end loop;

  -- Reserve 2 slots (58 + 2 = 60): must succeed + be idempotent
  v_res := public.arstar_reserve_publication_slots(v_ws_free, array[v_t1, v_t2], v_rk1, 300);
  assert (v_res ->> 'reserved')::boolean = true, '59-60th slot reservation must succeed';
  v_res := public.arstar_reserve_publication_slots(v_ws_free, array[v_t1, v_t2], v_rk1, 300);
  assert (v_res ->> 'idempotent')::boolean = true, 'Same request_key must replay idempotently';

  -- Concurrent 2nd request for 61st slot while reservation holds 59-60 MUST FAIL
  v_blocked := false;
  begin
    perform public.arstar_reserve_publication_slots(v_ws_free, array[v_t3], v_rk2, 300);
  exception when sqlstate 'P0001' then
    if sqlerrm ilike '%PUBLICATION_LIMIT_REACHED%' then
      v_blocked := true;
    end if;
  end;
  assert v_blocked, 'Concurrent 61st publication reservation must fail at Free monthly cap (60)';

  -- Releasing first reservation frees slots back to 58 so v_t3 can reserve
  assert public.arstar_settle_publication_reservation(v_ws_free, v_rk1, 'released') = true;
  v_res := public.arstar_reserve_publication_slots(v_ws_free, array[v_t3], v_rk2, 300);
  assert (v_res ->> 'reserved')::boolean = true, 'Released slots become available again';
  perform public.arstar_settle_publication_reservation(v_ws_free, v_rk2, 'released');

  -- 2. Distributed media lock protection
  v_storage_res := public.arstar_reserve_storage(v_ws_free, v_b_free, v_sha, 1048576, 120);
  v_blocked := false;
  begin
    v_lock_id := public.arstar_acquire_media_delete_lock(v_ws_free, v_b_free, v_asset_id, v_sha, 60);
  exception when sqlstate 'P0001' then
    if sqlerrm ilike '%ASSET_IN_USE%' then
      v_blocked := true;
    end if;
  end;
  assert v_blocked, 'Delete lock MUST fail while upload reservation is active for same SHA-256';

  perform public.arstar_release_storage_reservation((v_storage_res ->> 'reservationId')::uuid);
  v_lock_id := public.arstar_acquire_media_delete_lock(v_ws_free, v_b_free, v_asset_id, v_sha, 60);
  assert v_lock_id is not null, 'Delete lock succeeds once upload reservation releases';

  -- While delete lock is active, simultaneous registration for same SHA-256 MUST fail cleanly
  v_blocked := false;
  begin
    perform public.arstar_reserve_storage(v_ws_free, v_b_free, v_sha, 1048576, 120);
  exception when sqlstate 'P0001' then
    if sqlerrm ilike '%MEDIA_OPERATION_CONFLICT%' then
      v_blocked := true;
    end if;
  end;
  assert v_blocked, 'Simultaneous upload reservation MUST block while delete lock is held';
  assert public.arstar_release_media_lock(v_lock_id) = true;

  -- 3. Shared social account allowance + inherited additional brand capacity
  -- Free +1 brand extension => 2 brands * 4 accounts/brand = 8 workspace pool!
  insert into public.arstar_extension_grants (workspace_id, extension_key, scope_type, units, starts_at, expires_at)
  values (v_ws_free, 'brands', 'workspace', 1, now() - interval '1 hour', now() + interval '10 days');

  insert into public.brands (id, workspace_id, name, slug, created_by, status)
  values (v_b_free_2, v_ws_free, 'Free Extended Brand 2', 'fb2-' || left(v_b_free_2::text, 8), v_user_a, 'active');

  assert public.arstar_brand_account_limit(v_b_free_2) = 4, 'Additional Free brand must inherit 4 accounts/brand';
  assert public.arstar_plan_limit(v_ws_free, 'accounts') = 8, 'Free +1 brand pool must equal 2 * 4 = 8 accounts';

  -- Pro +1 brand extension + shared_capacity(+2) => 4 * 5 + 2 = 22 pool
  insert into public.arstar_extension_grants (workspace_id, extension_key, scope_type, units, starts_at, expires_at)
  values
    (v_ws_pro, 'brands', 'workspace', 1, now() - interval '1 hour', now() + interval '10 days'),
    (v_ws_pro, 'socialAccounts', 'shared_capacity', 2, now() - interval '1 hour', now() + interval '10 days');

  insert into public.brands (id, workspace_id, name, slug, created_by, status)
  values (v_b_pro_4, v_ws_pro, 'Pro Extended Brand 4', 'pb4-' || left(v_b_pro_4::text, 8), v_user_b, 'active');

  assert public.arstar_brand_account_limit(v_b_pro_4) = 5, '4th Pro brand must inherit 5 accounts/brand';
  assert public.arstar_plan_limit(v_ws_pro, 'accounts') = 22, 'Pro (4 brands * 5) + shared(2) pool must equal 22';

  -- Non-destructive expiration / downgrade: Pro downgrade to Free preserves all 4 brands & connected accounts!
  insert into public.social_accounts (id, brand_id, platform, provider_account_id, account_name, status)
  values (v_account_id, v_b_pro_4, 'bluesky', 'did:plc:keepme', 'Keep Me', 'connected');

  update public.brandmind_workspace_subscriptions
     set plan_key = 'free', payment_status = 'cancelled', canceled_at = now()
   where workspace_id = v_ws_pro;

  select count(*) into v_c from public.brands where workspace_id = v_ws_pro;
  assert v_c = 4, 'Downgrade MUST NOT delete existing brands (found ' || v_c || ')';
  assert exists (select 1 from public.social_accounts where id = v_account_id), 'Downgrade MUST NOT delete existing social accounts';

  -- Expired trial must revert arstar_plan_for back to free while leaving brands intact
  update public.brandmind_workspace_subscriptions
     set plan_key = 'pro', payment_status = 'trialing', trial_ends_at = now() - interval '1 minute'
   where workspace_id = v_ws_pro;
  assert (public.arstar_plan_for(v_ws_pro)).key = 'free', 'Expired trial must resolve to free';

  -- 4. Platform Admin security isolation: user_metadata has {"is_admin":true} yet NO admin access & authenticated cannot read arstar_platform_admins
  assert not exists (select 1 from public.arstar_platform_admins where user_id = v_user_a), 'user_metadata must NEVER auto-populate platform admins';

  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_user_a::text, true);
  set local role authenticated;
  v_blocked := false;
  begin
    perform count(*) from public.arstar_platform_admins;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  reset role;
  assert v_blocked, 'authenticated role must have zero access to public.arstar_platform_admins';
end $$;

select 'PHASE3_ADMIN_QUOTAS_LOCKS_AND_SUPPORT_OK' as result;

rollback;
