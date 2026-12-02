-- Regression suite for FK index coverage, brand_assets SHA-256 index,
-- and privilege-hardened arstar_cleanup_stale_auth_and_discovery() RPC.

BEGIN;

DO $$
DECLARE
  v_missing text;
  v_u1 uuid := '11111111-1111-4111-8111-111111111111';
  v_b1 uuid;
  v_res jsonb;
  v_status text;
  v_oauth_left integer;
BEGIN
  -- 1. Zero unindexed foreign keys remain in public schema.
  SELECT string_agg(c.conrelid::regclass::text || '.' || c.conname, ', ' ORDER BY c.conrelid::regclass::text, c.conname)
  INTO v_missing
  FROM pg_constraint c
  WHERE c.contype = 'f'
    AND c.connamespace = 'public'::regnamespace
    AND NOT EXISTS (
      SELECT 1 FROM pg_index i
      WHERE i.indrelid = c.conrelid
        AND i.indisvalid
        AND (i.indkey::int2[])[0:array_length(c.conkey,1)-1] = c.conkey::int2[]
    );

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Expected 0 unindexed foreign keys in public schema, found: %', v_missing;
  END IF;

  -- 2. Verify SHA-256 partial functional index exists on brand_assets.
  IF to_regclass('public.brand_assets_brand_sha256_idx') IS NULL THEN
    RAISE EXCEPTION 'Missing brand_assets_brand_sha256_idx index';
  END IF;

  -- 3. Verify browser roles cannot execute cleanup RPC.
  IF has_function_privilege('anon', 'public.arstar_cleanup_stale_auth_and_discovery()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.arstar_cleanup_stale_auth_and_discovery()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Cleanup RPC must not be executable by anon or authenticated roles';
  END IF;

  -- 4. Verify cleanup RPC purges expired >24h OAuth states / candidates and marks >30m running crawls failed.
  SELECT b.id INTO v_b1
  FROM public.brands b
  JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id
  WHERE wm.user_id = v_u1
  LIMIT 1;

  INSERT INTO public.social_oauth_states (user_id, brand_id, provider, state, redirect_uri, expires_at)
  VALUES
    (v_u1, v_b1, 'facebook', 'expired-test-token-' || gen_random_uuid()::text, 'https://example.invalid/cb', now() - interval '48 hours'),
    (v_u1, v_b1, 'facebook', 'fresh-test-token-' || gen_random_uuid()::text, 'https://example.invalid/cb', now() + interval '10 minutes');

  INSERT INTO public.social_connection_candidates (user_id, brand_id, platform, provider_account_id, access_token_encrypted, expires_at)
  VALUES
    (v_u1, v_b1, 'facebook', 'cand-expired-1', 'enc-1', now() - interval '48 hours'),
    (v_u1, v_b1, 'facebook', 'cand-fresh-1', 'enc-2', now() + interval '10 minutes');

  INSERT INTO public.brand_discovery_runs (brand_id, root_url, crawl_mode, status, created_by, created_at)
  VALUES (v_b1, 'https://example.invalid', 'controlled', 'running', v_u1, now() - interval '45 minutes');

  SELECT public.arstar_cleanup_stale_auth_and_discovery() INTO v_res;

  IF coalesce((v_res ->> 'deleted_oauth_states')::integer, 0) < 1 THEN
    RAISE EXCEPTION 'Expected cleanup to delete expired oauth states, got %', v_res;
  END IF;
  IF coalesce((v_res ->> 'deleted_candidates')::integer, 0) < 1 THEN
    RAISE EXCEPTION 'Expected cleanup to delete expired social candidates, got %', v_res;
  END IF;
  IF coalesce((v_res ->> 'failed_stale_discovery_runs')::integer, 0) < 1 THEN
    RAISE EXCEPTION 'Expected cleanup to fail stale discovery run, got %', v_res;
  END IF;

  SELECT count(*) INTO v_oauth_left
  FROM public.social_oauth_states
  WHERE user_id = v_u1 AND state LIKE 'fresh-test-token-%';
  IF v_oauth_left <> 1 THEN
    RAISE EXCEPTION 'Expected fresh oauth state to remain intact, count=%', v_oauth_left;
  END IF;

  SELECT status INTO v_status
  FROM public.brand_discovery_runs
  WHERE brand_id = v_b1 AND root_url = 'https://example.invalid'
  LIMIT 1;
  IF v_status <> 'failed' THEN
    RAISE EXCEPTION 'Expected stale discovery run status=failed, got %', v_status;
  END IF;
END $$;

SELECT 'FK_INDEXES_AND_CLEANUP_HYGIENE_OK' AS result;

ROLLBACK;
