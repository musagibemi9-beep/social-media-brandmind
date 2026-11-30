-- Isolated PostgreSQL regression test for Phase 6 automation queues,
-- evergreen repeating metadata, tenant RLS, and automated website-inquiry followups.
BEGIN;

DO $$
DECLARE
  v_u1 uuid := '11111111-1111-4111-8111-111111111111';
  v_u2 uuid := '22222222-2222-4222-8222-222222222222';
  v_member uuid := gen_random_uuid();
  v_ws1 uuid;
  v_b1 uuid;
  v_b2 uuid;
  v_b1_archived uuid := gen_random_uuid();
  v_acc_b1_a uuid;
  v_acc_b1_b uuid;
  v_acc_b2 uuid;
  v_acc_expired uuid := gen_random_uuid();
  v_inq uuid := gen_random_uuid();
  v_res text;
  v_followup_count int;
  v_q1 jsonb;
  v_q2 jsonb;
  v_cid1 uuid;
  v_clone1 jsonb;
  v_clone2 jsonb;
  v_cloned_id uuid;
  v_cancel jsonb;
  v_t1 timestamptz := now() + interval '1 day';
  v_t2 timestamptz := now() + interval '2 days';
  v_t3 timestamptz := now() + interval '3 days';
BEGIN
  SELECT b.id, b.workspace_id INTO v_b1, v_ws1
  FROM public.brands b
  JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id
  WHERE wm.user_id = v_u1
  LIMIT 1;

  SELECT b.id INTO v_b2
  FROM public.brands b
  JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id
  WHERE wm.user_id = v_u2
  LIMIT 1;

  INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES (v_member, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'member@synthetic.invalid', '', '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Member User"}'::jsonb, now(), now());
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_ws1, v_member, 'member');

  SELECT id INTO v_acc_b1_a FROM public.social_accounts WHERE brand_id = v_b1 AND status = 'connected' ORDER BY id ASC LIMIT 1;
  SELECT id INTO v_acc_b1_b FROM public.social_accounts WHERE brand_id = v_b1 AND status = 'connected' ORDER BY id DESC LIMIT 1;
  SELECT id INTO v_acc_b2 FROM public.social_accounts WHERE brand_id = v_b2 AND status = 'connected' LIMIT 1;

  -- 1. User 1 configures recurring queue slots on Brand 1 under authenticated RLS
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.arstar_brand_publishing_queues (
    brand_id, timezone, slot_days, slot_times, evergreen_enabled, evergreen_cooldown_days, auto_crm_followups, updated_by
  ) VALUES (
    v_b1, 'Africa/Kampala', ARRAY[1, 3, 5]::smallint[], ARRAY['09:00', '15:00']::text[], true, 21, true, v_u1
  );

  -- Member role must be denied queue configuration writes under RLS
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_member::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  BEGIN
    UPDATE public.arstar_brand_publishing_queues
    SET auto_crm_followups = false, updated_by = v_member
    WHERE brand_id = v_b1;
    IF FOUND THEN
      RAISE EXCEPTION 'Expected RLS denial for member role updating queue rules';
    END IF;
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  -- Cross-tenant insert into Brand 2 must fail under RLS
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.arstar_brand_publishing_queues (brand_id, updated_by)
    VALUES (v_b2, v_u1);
    RAISE EXCEPTION 'Expected RLS denial on cross-tenant publishing queue insert';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%Expected RLS denial%' THEN RAISE; END IF;
  END;

  -- Invalid weekday slot (e.g. 9) must fail CHECK constraint
  BEGIN
    UPDATE public.arstar_brand_publishing_queues
    SET slot_days = ARRAY[9]::smallint[]
    WHERE brand_id = v_b1;
    RAISE EXCEPTION 'Expected CHECK violation on invalid slot_days';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%Expected CHECK violation%' THEN RAISE; END IF;
  END;

  RESET ROLE;

  -- 2. Accepted website inquiry must automatically create next_action and a 24h follow-up task
  INSERT INTO public.brandmind_crm_website_inquiries (
    id, brand_id, submission_id, contact_name, email, company, message, state
  ) VALUES (
    v_inq, v_b1, gen_random_uuid(), 'Automated Lead', 'autolead@example.com', 'Kampala Studio', 'Interested in monthly growth automation.', 'new'
  );

  SELECT public.arstarcom_review_website_inquiry(v_b1, v_inq, v_u1, 'accept') INTO v_res;
  IF v_res <> 'accepted' THEN
    RAISE EXCEPTION 'Expected accepted inquiry review, got %', v_res;
  END IF;

  SELECT count(*) INTO v_followup_count
  FROM public.brandmind_crm_followups f
  JOIN public.brandmind_crm_leads l ON l.id = f.lead_id
  WHERE l.brand_id = v_b1
    AND l.email = 'autolead@example.com'
    AND l.next_action IS NOT NULL
    AND f.status = 'open';

  IF v_followup_count <> 1 THEN
    RAISE EXCEPTION 'Expected 1 automatic open CRM followup task, found %', v_followup_count;
  END IF;

  -- 3. Phase 6 Hardening: Atomic queue slot allocation, RBAC, brand/token guards, quota, evergreen deduplication, cancellation
  -- 3a. Member cannot queue posts
  BEGIN
    PERFORM public.arstar_queue_content_atomic(
      v_member, v_b1, NULL,
      jsonb_build_object('title', 'Member Blocked', 'caption', 'Should fail'),
      ARRAY[v_acc_b1_a], ARRAY[v_t1, v_t2], false, 21, 0
    );
    RAISE EXCEPTION 'Expected PERMISSION_DENIED for workspace member queuing post';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%PERMISSION_DENIED%' THEN RAISE; END IF;
  END;

  -- 3b. Cross-brand destination rejected
  BEGIN
    PERFORM public.arstar_queue_content_atomic(
      v_u1, v_b1, NULL,
      jsonb_build_object('title', 'Cross Brand', 'caption', 'Should fail'),
      ARRAY[v_acc_b2], ARRAY[v_t1, v_t2], false, 21, 0
    );
    RAISE EXCEPTION 'Expected BRAND_MISMATCH for cross-brand account';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%BRAND_MISMATCH%' THEN RAISE; END IF;
  END;

  -- 3c. Expired social token without refresh token rejected
  INSERT INTO public.social_accounts (id, brand_id, platform, provider_account_id, account_name, username, status, token_expires_at)
  VALUES (v_acc_expired, v_b1, 'linkedin', 'li-expired', 'Expired LI', 'expiredli', 'connected', now() - interval '2 hours');
  BEGIN
    PERFORM public.arstar_queue_content_atomic(
      v_u1, v_b1, NULL,
      jsonb_build_object('title', 'Expired Token', 'caption', 'Should fail'),
      ARRAY[v_acc_expired], ARRAY[v_t1, v_t2], false, 21, 0
    );
    RAISE EXCEPTION 'Expected ACCOUNT_EXPIRED for expired token';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%ACCOUNT_EXPIRED%' THEN RAISE; END IF;
  END;

  -- 3d. Archived brand rejected
  INSERT INTO public.brands (id, workspace_id, name, slug, status, created_by)
  VALUES (v_b1_archived, v_ws1, 'Archived Brand', 'archived-brand-p6', 'archived', v_u1);
  BEGIN
    PERFORM public.arstar_queue_content_atomic(
      v_u1, v_b1_archived, NULL,
      jsonb_build_object('title', 'Archived Brand Post', 'caption', 'Should fail'),
      ARRAY[v_acc_b1_a], ARRAY[v_t1, v_t2], false, 21, 0
    );
    RAISE EXCEPTION 'Expected BRAND_ARCHIVED for archived brand';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%BRAND_ARCHIVED%' THEN RAISE; END IF;
  END;

  -- 3e. Sequential atomic slot picks avoid collisions without falling into the same slot
  v_q1 := public.arstar_queue_content_atomic(
    v_u1, v_b1, NULL,
    jsonb_build_object('title', 'Evergreen Anchor', 'caption', 'First slot post', 'hashtags', jsonb_build_array('growth')),
    ARRAY[v_acc_b1_a], ARRAY[v_t1, v_t2], true, 21, 2
  );
  v_cid1 := (v_q1->>'contentId')::uuid;

  v_q2 := public.arstar_queue_content_atomic(
    v_u1, v_b1, NULL,
    jsonb_build_object('title', 'Second Queued Post', 'caption', 'Must pick second slot'),
    ARRAY[v_acc_b1_b], ARRAY[v_t1, v_t2], false, 21, 0
  );
  IF (v_q2->>'scheduledAt')::timestamptz = (v_q1->>'scheduledAt')::timestamptz THEN
    RAISE EXCEPTION 'Expected second queued post to take next free slot instead of colliding on %', v_q1->>'scheduledAt';
  END IF;

  -- Exhausted slots must raise QUEUE_SLOTS_EXHAUSTED
  BEGIN
    PERFORM public.arstar_queue_content_atomic(
      v_u1, v_b1, NULL,
      jsonb_build_object('title', 'Overflow Post', 'caption', 'No free slot left'),
      ARRAY[v_acc_b1_a], ARRAY[v_t1, v_t2], false, 21, 0
    );
    RAISE EXCEPTION 'Expected QUEUE_SLOTS_EXHAUSTED when all candidates are taken';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%QUEUE_SLOTS_EXHAUSTED%' THEN RAISE; END IF;
  END;

  -- 3f. Monthly publication quota includes queued backlog
  UPDATE public.brandmind_workspace_subscriptions
     SET plan_key = 'free', payment_status = 'free'
   WHERE workspace_id = v_ws1;
  -- Insert dummy queued targets until free plan monthly limit (15) is reached, then verify queuing fails
  UPDATE public.arstar_plans SET publication_limit = 2 WHERE key = 'free';
  BEGIN
    PERFORM public.arstar_queue_content_atomic(
      v_u1, v_b1, NULL,
      jsonb_build_object('title', 'Over Quota Post', 'caption', 'Blocked by queued backlog'),
      ARRAY[v_acc_b1_a], ARRAY[v_t3], false, 21, 0
    );
    RAISE EXCEPTION 'Expected PUBLICATION_LIMIT_REACHED when queued backlog saturates monthly allowance';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%PUBLICATION_LIMIT_REACHED%' THEN RAISE; END IF;
  END;
  UPDATE public.arstar_plans SET publication_limit = 30 WHERE key = 'free';

  -- 3g. Evergreen cloning runs exactly once & partial unique index blocks concurrent duplicates
  UPDATE public.content_targets
     SET status = 'published', published_at = now()
   WHERE content_id = v_cid1;
  UPDATE public.content_items
     SET status = 'published', published_at = now(), scheduled_at = NULL
   WHERE id = v_cid1;

  v_clone1 := public.arstar_clone_evergreen_cycle(
    v_cid1,
    ARRAY[now() + interval '25 days', now() + interval '28 days'],
    21
  );
  IF coalesce((v_clone1->>'cloned')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Expected evergreen cycle clone to succeed, got %', v_clone1;
  END IF;
  v_cloned_id := (v_clone1->>'clonedContentId')::uuid;

  v_clone2 := public.arstar_clone_evergreen_cycle(
    v_cid1,
    ARRAY[now() + interval '30 days'],
    21
  );
  IF coalesce((v_clone2->>'cloned')::boolean, false) IS NOT FALSE THEN
    RAISE EXCEPTION 'Expected duplicate evergreen clone attempt to be rejected, got %', v_clone2;
  END IF;

  -- Partial unique index must prevent direct duplicate active evergreen cycle
  BEGIN
    INSERT INTO public.content_items (
      brand_id, created_by, title, caption, status, scheduled_at, evergreen_source_id
    ) VALUES (
      v_b1, v_u1, 'Duplicate Active Cycle', 'Should violate unique index', 'scheduled', now() + interval '35 days', v_cid1
    );
    RAISE EXCEPTION 'Expected content_items_one_active_evergreen_cycle_idx unique violation';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  -- 3h. Canceling evergreen automation stops chain and removes queued clone back to draft
  v_cancel := public.arstar_cancel_evergreen_automation(v_cloned_id, v_u1, true);
  IF coalesce((v_cancel->>'cancelled')::boolean, false) IS NOT TRUE
     OR coalesce((v_cancel->>'removedQueuedTargets')::int, 0) < 1 THEN
    RAISE EXCEPTION 'Expected evergreen cancellation to unqueue pending targets, got %', v_cancel;
  END IF;
END $$;

SELECT 'PHASE6_AUTOMATION_QUEUES_AND_CRM_RULES_OK' AS status;

ROLLBACK;
