-- Phase 5 Regression Test: non-overwriting upgrade/storage/extension requests,
-- atomic admin approval retaining primary subscription plan, and ticket metadata.

BEGIN;

DO $$
DECLARE
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_admin uuid := '22222222-2222-4222-8222-222222222222';
  v_ws uuid;
  v_req_upgrade uuid;
  v_req_storage uuid;
  v_req_ext uuid;
  v_pending_cnt integer;
  v_sub_plan text;
  v_ext_units integer;
  v_grant_count_before bigint;
  v_grant_count_after bigint;
BEGIN
  SELECT workspace_id INTO v_ws
    FROM public.workspace_members
   WHERE user_id = v_owner
   LIMIT 1;

  IF v_ws IS NULL THEN
    RAISE EXCEPTION 'Expected seed workspace for user %', v_owner;
  END IF;

  -- Ensure baseline subscription is free
  INSERT INTO public.brandmind_workspace_subscriptions (workspace_id, plan_key, account_limit, payment_status, access_grant_source)
  VALUES (v_ws, 'free', 4, 'free', 'free_default')
  ON CONFLICT (workspace_id) DO UPDATE
    SET plan_key = 'free', account_limit = 4, payment_status = 'free', access_grant_source = 'free_default';

  -- Customer submits 3 unrelated pending requests concurrently (same workspace_id, user_id, plan_key='free' or 'pro')
  INSERT INTO public.brandmind_upgrade_requests (
    workspace_id, user_id, plan_key, request_type, request_key, current_plan_key, requested_units, notes, status, progress_stage
  ) VALUES (
    v_ws, v_owner, 'pro', 'upgrade', 'pro', 'free', 1, 'Need 3 brands', 'pending', 'submitted'
  ) RETURNING id INTO v_req_upgrade;

  INSERT INTO public.brandmind_upgrade_requests (
    workspace_id, user_id, plan_key, request_type, request_key, current_plan_key, requested_units, notes, status, progress_stage
  ) VALUES (
    v_ws, v_owner, 'free', 'storage_package', 'storage_10gb', 'free', 10240, 'Retain Free, add 10 GB', 'pending', 'submitted'
  ) RETURNING id INTO v_req_storage;

  INSERT INTO public.brandmind_upgrade_requests (
    workspace_id, user_id, plan_key, request_type, request_key, current_plan_key, requested_units, notes, status, progress_stage
  ) VALUES (
    v_ws, v_owner, 'free', 'extension', 'ext_brands', 'free', 2, 'Retain Free, add 2 brand slots', 'pending', 'submitted'
  ) RETURNING id INTO v_req_ext;

  SELECT count(*) INTO v_pending_cnt
    FROM public.brandmind_upgrade_requests
   WHERE id IN (v_req_upgrade, v_req_storage, v_req_ext)
     AND status = 'pending';

  IF v_pending_cnt <> 3 THEN
    RAISE EXCEPTION 'Expected all 3 distinct pending billing requests to coexist, found %', v_pending_cnt;
  END IF;

  -- Duplicate pending request on exact same target must still be prevented
  BEGIN
    INSERT INTO public.brandmind_upgrade_requests (
      workspace_id, user_id, plan_key, request_type, request_key, current_plan_key, status
    ) VALUES (
      v_ws, v_owner, 'free', 'storage_package', 'storage_10gb', 'free', 'pending'
    );
    RAISE EXCEPTION 'Expected duplicate pending storage_10gb request to fail unique constraint';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  -- Admin approves standalone storage request: must grant storageMB extension AND retain primary plan_key='free'
  PERFORM public.arstar_admin_review_upgrade_tx(
    v_admin, 'super_admin', v_req_storage, 'approved', 'Granted 10 GB storage without forcing plan upgrade',
    true, 'Approved 10 GB standalone storage request', 'hash123', 'pg-test'
  );

  SELECT plan_key INTO v_sub_plan
    FROM public.brandmind_workspace_subscriptions
   WHERE workspace_id = v_ws;

  IF v_sub_plan <> 'free' THEN
    RAISE EXCEPTION 'Expected primary plan_key to remain free after standalone storage grant, got %', v_sub_plan;
  END IF;

  SELECT units INTO v_ext_units
    FROM public.arstar_extension_grants
   WHERE workspace_id = v_ws AND extension_key = 'storageMB' AND revoked_at IS NULL
   ORDER BY created_at DESC LIMIT 1;

  IF v_ext_units IS DISTINCT FROM 10240 THEN
    RAISE EXCEPTION 'Expected 10240 MB extension grant from storage_10gb approval, got %', v_ext_units;
  END IF;

  -- Idempotent repeat approval on an already fulfilled request must not duplicate extension grants
  SELECT count(*) INTO v_grant_count_before FROM public.arstar_extension_grants WHERE workspace_id = v_ws;
  PERFORM public.arstar_admin_review_upgrade_tx(
    v_admin, 'super_admin', v_req_storage, 'approved', 'Repeated request',
    true, 'Repeat identical approval', 'hash123', 'pg-test'
  );
  SELECT count(*) INTO v_grant_count_after FROM public.arstar_extension_grants WHERE workspace_id = v_ws;
  IF v_grant_count_after <> v_grant_count_before THEN
    RAISE EXCEPTION 'Repeated approval duplicated capacity (% vs %)', v_grant_count_before, v_grant_count_after;
  END IF;

  -- Changing a fulfilled decision must be rejected with UPGRADE_ALREADY_REVIEWED
  BEGIN
    PERFORM public.arstar_admin_review_upgrade_tx(
      v_admin, 'super_admin', v_req_storage, 'rejected', 'Try overriding fulfilled decision',
      false, 'Override attempt', 'hash123', 'pg-test'
    );
    RAISE EXCEPTION 'Expected UPGRADE_ALREADY_REVIEWED error';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%UPGRADE_ALREADY_REVIEWED%' THEN
      RAISE;
    END IF;
  END;

  -- Customer role must not be able to insert or mutate billing requests directly
  IF has_table_privilege('authenticated', 'public.brandmind_upgrade_requests', 'INSERT')
     OR has_column_privilege('authenticated', 'public.brandmind_upgrade_requests', 'status', 'INSERT')
     OR has_column_privilege('authenticated', 'public.brandmind_upgrade_requests', 'requested_units', 'UPDATE') THEN
    RAISE EXCEPTION 'Customer role can still mutate billing requests directly';
  END IF;
END $$;

SELECT 'PHASE5_BILLING_REQUESTS_AND_ADMIN_OPS_OK' AS result;

ROLLBACK;
