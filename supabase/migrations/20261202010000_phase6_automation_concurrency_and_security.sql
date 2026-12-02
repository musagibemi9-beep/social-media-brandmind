-- Phase 6 Hardening: Atomic Queue Slot Allocation, Evergreen Deduplication & Cancellation,
-- Strict Publisher RBAC on Queue Rules, and Full Monthly Quota Serialization

-- Ensure repo schema parity with live DB for refresh token expiration checks.
ALTER TABLE public.social_accounts
  ADD COLUMN IF NOT EXISTS refresh_token_expires_at timestamptz;

-- ---------------------------------------------------------------------------
-- 1. Restrict queue rule mutations to workspace owners and admins (matching publish-now RBAC)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS arstar_brand_publishing_queues_insert ON public.arstar_brand_publishing_queues;
CREATE POLICY arstar_brand_publishing_queues_insert
  ON public.arstar_brand_publishing_queues
  FOR INSERT TO authenticated
  WITH CHECK (
    (updated_by IS NULL OR updated_by = (SELECT auth.uid()))
    AND EXISTS (
      SELECT 1
      FROM public.brands b
      JOIN public.workspaces w ON w.id = b.workspace_id
      LEFT JOIN public.workspace_members wm
        ON wm.workspace_id = b.workspace_id
       AND wm.user_id = (SELECT auth.uid())
      WHERE b.id = arstar_brand_publishing_queues.brand_id
        AND b.status <> 'archived'
        AND (
          w.owner_id = (SELECT auth.uid())
          OR wm.role IN ('owner', 'admin')
        )
    )
  );

DROP POLICY IF EXISTS arstar_brand_publishing_queues_update ON public.arstar_brand_publishing_queues;
CREATE POLICY arstar_brand_publishing_queues_update
  ON public.arstar_brand_publishing_queues
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.brands b
      JOIN public.workspaces w ON w.id = b.workspace_id
      LEFT JOIN public.workspace_members wm
        ON wm.workspace_id = b.workspace_id
       AND wm.user_id = (SELECT auth.uid())
      WHERE b.id = arstar_brand_publishing_queues.brand_id
        AND b.status <> 'archived'
        AND (
          w.owner_id = (SELECT auth.uid())
          OR wm.role IN ('owner', 'admin')
        )
    )
  )
  WITH CHECK (
    (updated_by IS NULL OR updated_by = (SELECT auth.uid()))
    AND EXISTS (
      SELECT 1
      FROM public.brands b
      JOIN public.workspaces w ON w.id = b.workspace_id
      LEFT JOIN public.workspace_members wm
        ON wm.workspace_id = b.workspace_id
       AND wm.user_id = (SELECT auth.uid())
      WHERE b.id = arstar_brand_publishing_queues.brand_id
        AND b.status <> 'archived'
        AND (
          w.owner_id = (SELECT auth.uid())
          OR wm.role IN ('owner', 'admin')
        )
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Database-enforced Evergreen active-cycle uniqueness & queued slot index
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS content_items_one_active_evergreen_cycle_idx
  ON public.content_items (evergreen_source_id)
  WHERE evergreen_source_id IS NOT NULL AND status IN ('draft', 'approved', 'scheduled');

CREATE INDEX IF NOT EXISTS content_targets_queued_slot_lookup_idx
  ON public.content_targets (scheduled_at)
  WHERE status = 'queued' AND scheduled_at IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Atomic transactional queue slot allocation + content/target creation RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.arstar_queue_content_atomic(
  p_actor_id uuid,
  p_brand_id uuid,
  p_content_id uuid,
  p_new_content jsonb,
  p_account_ids uuid[],
  p_candidate_slots timestamptz[],
  p_evergreen_enabled boolean DEFAULT false,
  p_evergreen_repeat_days integer DEFAULT 21,
  p_evergreen_cycles integer DEFAULT 3
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_workspace_id uuid;
  v_brand_status text;
  v_owner_id uuid;
  v_member_role text;
  v_distinct_accounts uuid[];
  v_valid_account_count integer;
  v_content_status text;
  v_content_brand uuid;
  v_resolved_content_id uuid;
  v_slot timestamptz;
  v_candidate timestamptz;
  v_month_start timestamptz;
  v_month_end timestamptz;
  v_now timestamptz := now();
  v_current_month_start timestamptz := date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_limit integer;
  v_published_used bigint := 0;
  v_reserved_used bigint := 0;
  v_queued_used bigint := 0;
  v_incoming bigint := 0;
  v_repeat_days integer := 21;
  v_cycles integer := 0;
  v_title text;
  v_caption text;
  v_hashtags jsonb;
  v_platform text;
  v_format text;
  v_objective text;
  v_source_content text;
  v_source_url text;
  v_ai_rationale text;
  v_media_urls jsonb;
  v_idea_id uuid;
  v_target_ids uuid[];
BEGIN
  IF p_actor_id IS NULL OR p_brand_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_QUEUE_REQUEST: actorId and brandId are required.' USING ERRCODE = '22023';
  END IF;

  SELECT array_agg(DISTINCT aid) INTO v_distinct_accounts
  FROM unnest(coalesce(p_account_ids, '{}'::uuid[])) AS aid
  WHERE aid IS NOT NULL;

  IF coalesce(array_length(v_distinct_accounts, 1), 0) = 0 THEN
    RAISE EXCEPTION 'EXPLICIT_DESTINATIONS_REQUIRED: Select at least one connected social account.' USING ERRCODE = '22023';
  END IF;

  IF coalesce(array_length(p_candidate_slots, 1), 0) = 0 THEN
    RAISE EXCEPTION 'QUEUE_SLOTS_EXHAUSTED: No upcoming candidate queue slots were supplied.' USING ERRCODE = '22023';
  END IF;

  SELECT b.workspace_id, b.status, w.owner_id
    INTO v_workspace_id, v_brand_status, v_owner_id
  FROM public.brands b
  JOIN public.workspaces w ON w.id = b.workspace_id
  WHERE b.id = p_brand_id;

  IF v_workspace_id IS NULL THEN
    RAISE EXCEPTION 'BRAND_NOT_FOUND: Brand not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_brand_status = 'archived' THEN
    RAISE EXCEPTION 'BRAND_ARCHIVED: Restore this archived brand before queuing posts.' USING ERRCODE = '23514';
  END IF;

  -- Serialize all workspace quota allocations and brand queue slot picks in a consistent lock order.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('arstar_pub:' || v_workspace_id::text)
  );

  SELECT b.status INTO v_brand_status
  FROM public.brands b
  WHERE b.id = p_brand_id
  FOR UPDATE;

  IF v_brand_status = 'archived' THEN
    RAISE EXCEPTION 'BRAND_ARCHIVED: Restore this archived brand before queuing posts.' USING ERRCODE = '23514';
  END IF;

  SELECT wm.role INTO v_member_role
  FROM public.workspace_members wm
  WHERE wm.workspace_id = v_workspace_id
    AND wm.user_id = p_actor_id;

  IF v_owner_id IS DISTINCT FROM p_actor_id AND coalesce(v_member_role, '') NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'PERMISSION_DENIED: Only workspace owners and administrators can schedule or queue posts.' USING ERRCODE = '42501';
  END IF;

  -- Validate every selected account belongs to this brand, is connected, non-archived, and has usable tokens.
  SELECT count(*) INTO v_valid_account_count
  FROM public.social_accounts sa
  WHERE sa.id = ANY(v_distinct_accounts);

  IF v_valid_account_count <> array_length(v_distinct_accounts, 1) THEN
    RAISE EXCEPTION 'ACCOUNT_NOT_FOUND: One or more selected social accounts do not exist.' USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.social_accounts sa
    WHERE sa.id = ANY(v_distinct_accounts)
      AND sa.brand_id <> p_brand_id
  ) THEN
    RAISE EXCEPTION 'BRAND_MISMATCH: Every publishing destination must belong to the same brand.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.social_accounts sa
    WHERE sa.id = ANY(v_distinct_accounts)
      AND (sa.status <> 'connected' OR coalesce(sa.metadata->>'brandmindArchived', 'false') = 'true')
  ) THEN
    RAISE EXCEPTION 'ACCOUNT_INACTIVE: One or more selected social accounts are disconnected or archived.' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.social_accounts sa
    WHERE sa.id = ANY(v_distinct_accounts)
      AND sa.token_expires_at IS NOT NULL
      AND sa.token_expires_at <= v_now
      AND NOT (
        sa.refresh_token_encrypted IS NOT NULL
        AND (sa.refresh_token_expires_at IS NULL OR sa.refresh_token_expires_at > v_now)
      )
  ) THEN
    RAISE EXCEPTION 'ACCOUNT_EXPIRED: One or more social account authorizations have expired. Reconnect before queuing.' USING ERRCODE = '23514';
  END IF;

  IF p_content_id IS NOT NULL THEN
    SELECT c.brand_id, c.status
      INTO v_content_brand, v_content_status
    FROM public.content_items c
    WHERE c.id = p_content_id
    FOR UPDATE;

    IF NOT FOUND OR v_content_brand <> p_brand_id THEN
      RAISE EXCEPTION 'CONTENT_NOT_FOUND: Content item not found for this brand.' USING ERRCODE = 'P0002';
    END IF;

    IF v_content_status NOT IN ('draft', 'approved', 'scheduled') THEN
      RAISE EXCEPTION 'CONTENT_HISTORY_LOCKED: Published, processing, or historical content cannot be queued directly.' USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.content_targets t WHERE t.content_id = p_content_id
    ) THEN
      RAISE EXCEPTION 'CONTENT_ALREADY_QUEUED: This post already has destinations configured. Open Calendar to adjust timing.' USING ERRCODE = '23505';
    END IF;

    v_resolved_content_id := p_content_id;
  ELSE
    IF p_new_content IS NULL OR pg_catalog.jsonb_typeof(p_new_content) <> 'object' THEN
      RAISE EXCEPTION 'INVALID_CONTENT_PAYLOAD: Provide contentId or newContent.' USING ERRCODE = '22023';
    END IF;
    v_title := coalesce(nullif(btrim(p_new_content->>'title'), ''), 'Untitled post');
    v_caption := coalesce(p_new_content->>'caption', '');
    v_hashtags := CASE
      WHEN pg_catalog.jsonb_typeof(p_new_content->'hashtags') = 'array' THEN p_new_content->'hashtags'
      ELSE '[]'::jsonb
    END;
    v_platform := coalesce(nullif(btrim(p_new_content->>'platform'), ''), 'multi-platform');
    v_format := coalesce(nullif(btrim(p_new_content->>'format'), ''), 'social-post');
    v_objective := nullif(btrim(p_new_content->>'objective'), '');
    v_source_content := nullif(p_new_content->>'sourceContent', '');
    v_source_url := nullif(btrim(p_new_content->>'sourceUrl'), '');
    v_ai_rationale := nullif(p_new_content->>'rationale', '');
    v_media_urls := CASE
      WHEN pg_catalog.jsonb_typeof(p_new_content->'mediaUrls') = 'array' THEN p_new_content->'mediaUrls'
      ELSE '[]'::jsonb
    END;
  END IF;

  -- Choose the first future candidate slot without a queued collision (+/- 15 minutes) for this brand.
  v_slot := NULL;
  FOR v_candidate IN
    SELECT s
    FROM unnest(p_candidate_slots) WITH ORDINALITY AS t(s, ord)
    WHERE s > v_now
    ORDER BY t.ord ASC
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM public.content_targets ct
      JOIN public.content_items ci ON ci.id = ct.content_id
      WHERE ci.brand_id = p_brand_id
        AND ct.status = 'queued'
        AND ct.scheduled_at IS NOT NULL
        AND ct.scheduled_at >= (v_candidate - interval '15 minutes')
        AND ct.scheduled_at <= (v_candidate + interval '15 minutes')
    ) THEN
      v_slot := v_candidate;
      EXIT;
    END IF;
  END LOOP;

  IF v_slot IS NULL THEN
    RAISE EXCEPTION 'QUEUE_SLOTS_EXHAUSTED: All upcoming queue slots are currently occupied. Adjust queue rules or schedule manually.' USING ERRCODE = '23505';
  END IF;

  -- Authoritative monthly publication quota check (including queued & active reservations for v_slot's UTC month).
  v_limit := public.arstar_plan_limit(v_workspace_id, 'publications');
  v_month_start := date_trunc('month', v_slot AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_month_end := (date_trunc('month', v_slot AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC';
  v_incoming := array_length(v_distinct_accounts, 1);

  IF v_limit IS NOT NULL THEN
    SELECT count(*)::bigint INTO v_published_used
    FROM public.arstar_publication_usage u
    WHERE u.workspace_id = v_workspace_id
      AND u.published_at >= v_month_start
      AND u.published_at < v_month_end;

    IF v_month_start = v_current_month_start THEN
      SELECT count(DISTINCT tid)::bigint INTO v_reserved_used
      FROM public.arstar_publication_reservations r
      CROSS JOIN LATERAL unnest(r.target_ids) AS tid
      WHERE r.workspace_id = v_workspace_id
        AND r.state = 'reserved'
        AND r.expires_at > v_now
        AND NOT EXISTS (SELECT 1 FROM public.arstar_publication_usage u WHERE u.target_id = tid);
    END IF;

    SELECT count(*)::bigint INTO v_queued_used
    FROM public.content_targets ct
    JOIN public.content_items ci ON ci.id = ct.content_id
    JOIN public.brands br ON br.id = ci.brand_id
    WHERE br.workspace_id = v_workspace_id
      AND ct.status IN ('queued', 'publishing')
      AND ct.scheduled_at >= v_month_start
      AND ct.scheduled_at < v_month_end
      AND NOT EXISTS (SELECT 1 FROM public.arstar_publication_usage u WHERE u.target_id = ct.id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.arstar_publication_reservations r
        WHERE r.workspace_id = v_workspace_id
          AND r.state = 'reserved'
          AND r.expires_at > v_now
          AND ct.id = ANY(r.target_ids)
      );

    IF (v_published_used + v_reserved_used + v_queued_used + v_incoming) > v_limit THEN
      RAISE EXCEPTION 'PUBLICATION_LIMIT_REACHED: Monthly publication allowance (% / month UTC) would be exceeded (used/queued %, incoming %).',
        v_limit, (v_published_used + v_reserved_used + v_queued_used), v_incoming
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF p_evergreen_enabled THEN
    v_repeat_days := CASE
      WHEN p_evergreen_repeat_days BETWEEN 7 AND 180 THEN p_evergreen_repeat_days
      ELSE 21
    END;
    v_cycles := CASE
      WHEN p_evergreen_cycles BETWEEN 1 AND 12 THEN p_evergreen_cycles
      ELSE 3
    END;
  ELSE
    v_repeat_days := NULL;
    v_cycles := 0;
  END IF;

  IF v_resolved_content_id IS NULL THEN
    INSERT INTO public.content_items (
      brand_id, created_by, title, caption, hashtags, platform, format,
      objective, source_content, source_url, ai_rationale, media_urls,
      status, scheduled_at, provider_post_ids,
      evergreen_enabled, evergreen_repeat_days, evergreen_remaining_cycles
    ) VALUES (
      p_brand_id, p_actor_id, v_title, v_caption, v_hashtags, v_platform, v_format,
      v_objective, v_source_content, v_source_url, v_ai_rationale, v_media_urls,
      'scheduled', v_slot, '{}'::jsonb,
      p_evergreen_enabled, v_repeat_days, v_cycles
    )
    RETURNING id INTO v_resolved_content_id;

    IF (p_new_content ? 'arstarIdeaId')
       AND (p_new_content->>'arstarIdeaId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
      v_idea_id := (p_new_content->>'arstarIdeaId')::uuid;
      PERFORM public.arstar_promote_idea_to_draft(p_brand_id, v_idea_id, v_resolved_content_id);
    END IF;
  ELSE
    UPDATE public.content_items
       SET status = 'scheduled',
           scheduled_at = v_slot,
           evergreen_enabled = CASE WHEN p_evergreen_enabled THEN true ELSE evergreen_enabled END,
           evergreen_repeat_days = CASE WHEN p_evergreen_enabled THEN v_repeat_days ELSE evergreen_repeat_days END,
           evergreen_remaining_cycles = CASE WHEN p_evergreen_enabled THEN v_cycles ELSE evergreen_remaining_cycles END,
           updated_at = v_now
     WHERE id = v_resolved_content_id;
  END IF;

  WITH inserted AS (
    INSERT INTO public.content_targets (
      content_id, social_account_id, status, scheduled_at, last_error, updated_at
    )
    SELECT v_resolved_content_id, aid, 'queued', v_slot, NULL, v_now
    FROM unnest(v_distinct_accounts) AS aid
    RETURNING id
  )
  SELECT array_agg(id) INTO v_target_ids FROM inserted;

  RETURN jsonb_build_object(
    'contentId', v_resolved_content_id,
    'scheduledAt', v_slot,
    'targetIds', coalesce(to_jsonb(v_target_ids), '[]'::jsonb),
    'evergreenEnabled', p_evergreen_enabled,
    'evergreenRepeatDays', v_repeat_days,
    'evergreenRemainingCycles', v_cycles
  );
END;
$$;

REVOKE ALL ON FUNCTION public.arstar_queue_content_atomic(uuid, uuid, uuid, jsonb, uuid[], timestamptz[], boolean, integer, integer)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arstar_queue_content_atomic(uuid, uuid, uuid, jsonb, uuid[], timestamptz[], boolean, integer, integer)
  TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Atomic Evergreen Claim & Cycle Cloning RPC (idempotent under concurrent workers)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.arstar_clone_evergreen_cycle(
  p_source_content_id uuid,
  p_candidate_slots timestamptz[],
  p_repeat_days integer DEFAULT 21
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_src public.content_items;
  v_root_id uuid;
  v_workspace_id uuid;
  v_brand_status text;
  v_usable_ids uuid[];
  v_slot timestamptz;
  v_candidate timestamptz;
  v_now timestamptz := now();
  v_min_at timestamptz;
  v_repeat_days integer;
  v_next_remaining integer;
  v_cloned_id uuid;
  v_limit integer;
  v_month_start timestamptz;
  v_month_end timestamptz;
  v_current_month_start timestamptz := date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_published_used bigint := 0;
  v_reserved_used bigint := 0;
  v_queued_used bigint := 0;
  v_incoming bigint := 0;
BEGIN
  IF p_source_content_id IS NULL THEN
    RETURN jsonb_build_object('cloned', false, 'reason', 'invalid_source');
  END IF;

  SELECT * INTO v_src
  FROM public.content_items
  WHERE id = p_source_content_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('cloned', false, 'reason', 'not_found');
  END IF;

  IF v_src.status <> 'published'
     OR NOT v_src.evergreen_enabled
     OR coalesce(v_src.evergreen_remaining_cycles, 0) <= 0 THEN
    RETURN jsonb_build_object('cloned', false, 'reason', 'not_eligible');
  END IF;

  SELECT b.workspace_id, b.status
    INTO v_workspace_id, v_brand_status
  FROM public.brands b
  WHERE b.id = v_src.brand_id;

  IF v_workspace_id IS NULL THEN
    RETURN jsonb_build_object('cloned', false, 'reason', 'brand_missing');
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('arstar_pub:' || v_workspace_id::text)
  );

  SELECT b.status INTO v_brand_status
  FROM public.brands b
  WHERE b.id = v_src.brand_id
  FOR UPDATE;

  IF v_brand_status = 'archived' THEN
    UPDATE public.content_items
       SET evergreen_enabled = false, evergreen_remaining_cycles = 0
     WHERE id = v_src.id;
    RETURN jsonb_build_object('cloned', false, 'reason', 'brand_archived');
  END IF;

  v_root_id := coalesce(v_src.evergreen_source_id, v_src.id);

  IF EXISTS (
    SELECT 1
    FROM public.content_items ci
    WHERE ci.evergreen_source_id = v_root_id
      AND ci.status IN ('draft', 'approved', 'scheduled')
  ) THEN
    UPDATE public.content_items
       SET evergreen_enabled = false, evergreen_remaining_cycles = 0
     WHERE id = v_src.id;
    RETURN jsonb_build_object('cloned', false, 'reason', 'cycle_already_active');
  END IF;

  -- Only carry forward originally published destinations that remain connected, non-archived, and authorized.
  SELECT array_agg(DISTINCT ct.social_account_id) INTO v_usable_ids
  FROM public.content_targets ct
  JOIN public.social_accounts sa ON sa.id = ct.social_account_id
  WHERE ct.content_id = v_src.id
    AND ct.status = 'published'
    AND sa.brand_id = v_src.brand_id
    AND sa.status = 'connected'
    AND coalesce(sa.metadata->>'brandmindArchived', 'false') <> 'true'
    AND (
      sa.token_expires_at IS NULL
      OR sa.token_expires_at > v_now
      OR (
        sa.refresh_token_encrypted IS NOT NULL
        AND (sa.refresh_token_expires_at IS NULL OR sa.refresh_token_expires_at > v_now)
      )
    );

  IF coalesce(array_length(v_usable_ids, 1), 0) = 0 THEN
    RETURN jsonb_build_object('cloned', false, 'reason', 'no_usable_accounts');
  END IF;

  v_repeat_days := CASE
    WHEN v_src.evergreen_repeat_days BETWEEN 7 AND 180 THEN v_src.evergreen_repeat_days
    WHEN p_repeat_days BETWEEN 7 AND 180 THEN p_repeat_days
    ELSE 21
  END;
  v_min_at := v_now + make_interval(days => v_repeat_days);

  v_slot := NULL;
  FOR v_candidate IN
    SELECT s
    FROM unnest(coalesce(p_candidate_slots, '{}'::timestamptz[])) WITH ORDINALITY AS t(s, ord)
    WHERE s >= v_min_at
    ORDER BY t.ord ASC
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM public.content_targets ct
      JOIN public.content_items ci ON ci.id = ct.content_id
      WHERE ci.brand_id = v_src.brand_id
        AND ct.status = 'queued'
        AND ct.scheduled_at IS NOT NULL
        AND ct.scheduled_at >= (v_candidate - interval '15 minutes')
        AND ct.scheduled_at <= (v_candidate + interval '15 minutes')
    ) THEN
      v_slot := v_candidate;
      EXIT;
    END IF;
  END LOOP;

  IF v_slot IS NULL THEN
    RETURN jsonb_build_object('cloned', false, 'reason', 'slots_exhausted');
  END IF;

  v_limit := public.arstar_plan_limit(v_workspace_id, 'publications');
  v_month_start := date_trunc('month', v_slot AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_month_end := (date_trunc('month', v_slot AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC';
  v_incoming := array_length(v_usable_ids, 1);

  IF v_limit IS NOT NULL THEN
    SELECT count(*)::bigint INTO v_published_used
    FROM public.arstar_publication_usage u
    WHERE u.workspace_id = v_workspace_id
      AND u.published_at >= v_month_start
      AND u.published_at < v_month_end;

    IF v_month_start = v_current_month_start THEN
      SELECT count(DISTINCT tid)::bigint INTO v_reserved_used
      FROM public.arstar_publication_reservations r
      CROSS JOIN LATERAL unnest(r.target_ids) AS tid
      WHERE r.workspace_id = v_workspace_id
        AND r.state = 'reserved'
        AND r.expires_at > v_now
        AND NOT EXISTS (SELECT 1 FROM public.arstar_publication_usage u WHERE u.target_id = tid);
    END IF;

    SELECT count(*)::bigint INTO v_queued_used
    FROM public.content_targets ct
    JOIN public.content_items ci ON ci.id = ct.content_id
    JOIN public.brands br ON br.id = ci.brand_id
    WHERE br.workspace_id = v_workspace_id
      AND ct.status IN ('queued', 'publishing')
      AND ct.scheduled_at >= v_month_start
      AND ct.scheduled_at < v_month_end
      AND NOT EXISTS (SELECT 1 FROM public.arstar_publication_usage u WHERE u.target_id = ct.id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.arstar_publication_reservations r
        WHERE r.workspace_id = v_workspace_id
          AND r.state = 'reserved'
          AND r.expires_at > v_now
          AND ct.id = ANY(r.target_ids)
      );

    IF (v_published_used + v_reserved_used + v_queued_used + v_incoming) > v_limit THEN
      RETURN jsonb_build_object('cloned', false, 'reason', 'quota_exhausted');
    END IF;
  END IF;

  v_next_remaining := greatest(0, v_src.evergreen_remaining_cycles - 1);

  INSERT INTO public.content_items (
    brand_id, created_by, title, caption, hashtags, platform, format,
    objective, source_content, source_url, ai_rationale, media_urls,
    status, scheduled_at, provider_post_ids,
    evergreen_enabled, evergreen_repeat_days, evergreen_remaining_cycles, evergreen_source_id
  ) VALUES (
    v_src.brand_id, v_src.created_by, v_src.title, v_src.caption, v_src.hashtags, v_src.platform, v_src.format,
    v_src.objective, v_src.source_content, v_src.source_url, v_src.ai_rationale, v_src.media_urls,
    'scheduled', v_slot, '{}'::jsonb,
    (v_next_remaining > 0), v_repeat_days, v_next_remaining, v_root_id
  )
  RETURNING id INTO v_cloned_id;

  INSERT INTO public.content_targets (
    content_id, social_account_id, status, scheduled_at, updated_at
  )
  SELECT v_cloned_id, aid, 'queued', v_slot, v_now
  FROM unnest(v_usable_ids) AS aid;

  UPDATE public.content_items
     SET evergreen_enabled = false,
         evergreen_remaining_cycles = 0
   WHERE id = v_src.id;

  RETURN jsonb_build_object(
    'cloned', true,
    'clonedContentId', v_cloned_id,
    'rootContentId', v_root_id,
    'scheduledAt', v_slot,
    'remainingCycles', v_next_remaining
  );
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('cloned', false, 'reason', 'cycle_already_active');
END;
$$;

REVOKE ALL ON FUNCTION public.arstar_clone_evergreen_cycle(uuid, timestamptz[], integer)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arstar_clone_evergreen_cycle(uuid, timestamptz[], integer)
  TO service_role;

-- ---------------------------------------------------------------------------
-- 5. Atomic Automation Cancellation RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.arstar_cancel_evergreen_automation(
  p_content_id uuid,
  p_actor_id uuid,
  p_cancel_queued_targets boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item public.content_items;
  v_workspace_id uuid;
  v_owner_id uuid;
  v_member_role text;
  v_root_id uuid;
  v_disabled_count integer := 0;
  v_removed_targets integer := 0;
  v_chain_id uuid;
BEGIN
  IF p_content_id IS NULL OR p_actor_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_CANCEL_REQUEST: contentId and actorId are required.' USING ERRCODE = '22023';
  END IF;

  SELECT c.* INTO v_item
  FROM public.content_items c
  WHERE c.id = p_content_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CONTENT_NOT_FOUND: Content item not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT b.workspace_id, w.owner_id
    INTO v_workspace_id, v_owner_id
  FROM public.brands b
  JOIN public.workspaces w ON w.id = b.workspace_id
  WHERE b.id = v_item.brand_id;

  SELECT wm.role INTO v_member_role
  FROM public.workspace_members wm
  WHERE wm.workspace_id = v_workspace_id
    AND wm.user_id = p_actor_id;

  IF v_owner_id IS DISTINCT FROM p_actor_id AND coalesce(v_member_role, '') NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'PERMISSION_DENIED: Only workspace owners and administrators can cancel automation.' USING ERRCODE = '42501';
  END IF;

  v_root_id := coalesce(v_item.evergreen_source_id, v_item.id);

  WITH locked AS (
    SELECT ci.id, ci.status
    FROM public.content_items ci
    WHERE ci.brand_id = v_item.brand_id
      AND (ci.id = p_content_id OR ci.id = v_root_id OR ci.evergreen_source_id = v_root_id)
    ORDER BY ci.id
    FOR UPDATE
  ),
  updated AS (
    UPDATE public.content_items ci
       SET evergreen_enabled = false,
           evergreen_remaining_cycles = 0
      FROM locked
     WHERE ci.id = locked.id
       AND (ci.evergreen_enabled = true OR ci.evergreen_remaining_cycles > 0)
    RETURNING ci.id
  )
  SELECT count(*)::integer INTO v_disabled_count FROM updated;

  IF p_cancel_queued_targets THEN
    WITH deleted AS (
      DELETE FROM public.content_targets ct
      USING public.content_items ci
      WHERE ct.content_id = ci.id
        AND ci.brand_id = v_item.brand_id
        AND (ci.id = p_content_id OR ci.id = v_root_id OR ci.evergreen_source_id = v_root_id)
        AND ci.status IN ('draft', 'approved', 'scheduled')
        AND ct.status = 'queued'
        AND coalesce(ct.attempt_count, 0) = 0
        AND ct.provider_post_id IS NULL
        AND ct.published_at IS NULL
      RETURNING ct.content_id
    )
    SELECT count(*)::integer INTO v_removed_targets FROM deleted;

    FOR v_chain_id IN
      SELECT ci.id
      FROM public.content_items ci
      WHERE ci.brand_id = v_item.brand_id
        AND (ci.id = p_content_id OR ci.id = v_root_id OR ci.evergreen_source_id = v_root_id)
        AND ci.status = 'scheduled'
    LOOP
      PERFORM public.reset_content_draft_if_no_targets(v_chain_id);
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'cancelled', true,
    'contentId', p_content_id,
    'rootContentId', v_root_id,
    'disabledItems', v_disabled_count,
    'removedQueuedTargets', v_removed_targets
  );
END;
$$;

REVOKE ALL ON FUNCTION public.arstar_cancel_evergreen_automation(uuid, uuid, boolean)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arstar_cancel_evergreen_automation(uuid, uuid, boolean)
  TO service_role;
