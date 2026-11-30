-- Isolated PostgreSQL regression test for Phase 6 automation queues,
-- evergreen repeating metadata, tenant RLS, and automated website-inquiry followups.
BEGIN;

DO $$
DECLARE
  v_u1 uuid := '11111111-1111-4111-8111-111111111111';
  v_u2 uuid := '22222222-2222-4222-8222-222222222222';
  v_b1 uuid;
  v_b2 uuid;
  v_inq uuid := gen_random_uuid();
  v_res text;
  v_followup_count int;
BEGIN
  SELECT b.id INTO v_b1
  FROM public.brands b
  JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id
  WHERE wm.user_id = v_u1
  LIMIT 1;

  SELECT b.id INTO v_b2
  FROM public.brands b
  JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id
  WHERE wm.user_id = v_u2
  LIMIT 1;

  -- 1. User 1 configures recurring queue slots on Brand 1 under authenticated RLS
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.arstar_brand_publishing_queues (
    brand_id, timezone, slot_days, slot_times, evergreen_enabled, evergreen_cooldown_days, auto_crm_followups, updated_by
  ) VALUES (
    v_b1, 'Africa/Kampala', ARRAY[1, 3, 5]::smallint[], ARRAY['09:00', '15:00']::text[], true, 21, true, v_u1
  );

  -- Cross-tenant insert into Brand 2 must fail under RLS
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
END $$;

SELECT 'PHASE6_AUTOMATION_QUEUES_AND_CRM_RULES_OK' AS status;

ROLLBACK;
