-- Phase 6: Recurring Brand Publishing Queues, Evergreen Content Loops, and Automated CRM Follow-Up Rules

CREATE TABLE IF NOT EXISTS public.arstar_brand_publishing_queues (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  timezone text NOT NULL DEFAULT 'Africa/Kampala' CHECK (char_length(btrim(timezone)) BETWEEN 2 AND 64),
  slot_days smallint[] NOT NULL DEFAULT ARRAY[1, 3, 5]::smallint[]
    CHECK (cardinality(slot_days) BETWEEN 1 AND 7 AND slot_days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  slot_times text[] NOT NULL DEFAULT ARRAY['09:00', '15:00']::text[]
    CHECK (cardinality(slot_times) BETWEEN 1 AND 8),
  default_account_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  evergreen_enabled boolean NOT NULL DEFAULT false,
  evergreen_cooldown_days integer NOT NULL DEFAULT 21 CHECK (evergreen_cooldown_days BETWEEN 7 AND 180),
  auto_crm_followups boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS arstar_brand_publishing_queues_updated_by_idx
  ON public.arstar_brand_publishing_queues (updated_by)
  WHERE updated_by IS NOT NULL;

ALTER TABLE public.arstar_brand_publishing_queues ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.arstar_brand_publishing_queues FROM public, anon;
GRANT SELECT, INSERT, UPDATE ON public.arstar_brand_publishing_queues TO authenticated;
GRANT ALL ON public.arstar_brand_publishing_queues TO service_role;

DROP POLICY IF EXISTS arstar_brand_publishing_queues_select ON public.arstar_brand_publishing_queues;
CREATE POLICY arstar_brand_publishing_queues_select
  ON public.arstar_brand_publishing_queues
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.brands b
      WHERE b.id = arstar_brand_publishing_queues.brand_id
        AND public.is_workspace_member(b.workspace_id)
    )
  );

DROP POLICY IF EXISTS arstar_brand_publishing_queues_insert ON public.arstar_brand_publishing_queues;
CREATE POLICY arstar_brand_publishing_queues_insert
  ON public.arstar_brand_publishing_queues
  FOR INSERT TO authenticated
  WITH CHECK (
    (updated_by IS NULL OR updated_by = (SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.brands b
      WHERE b.id = arstar_brand_publishing_queues.brand_id
        AND b.status <> 'archived'
        AND public.is_workspace_member(b.workspace_id)
    )
  );

DROP POLICY IF EXISTS arstar_brand_publishing_queues_update ON public.arstar_brand_publishing_queues;
CREATE POLICY arstar_brand_publishing_queues_update
  ON public.arstar_brand_publishing_queues
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.brands b
      WHERE b.id = arstar_brand_publishing_queues.brand_id
        AND b.status <> 'archived'
        AND public.is_workspace_member(b.workspace_id)
    )
  )
  WITH CHECK (
    (updated_by IS NULL OR updated_by = (SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.brands b
      WHERE b.id = arstar_brand_publishing_queues.brand_id
        AND b.status <> 'archived'
        AND public.is_workspace_member(b.workspace_id)
    )
  );

-- Evergreen repeating metadata on content_items (explicit user opt-in per post)
ALTER TABLE public.content_items
  ADD COLUMN IF NOT EXISTS evergreen_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS evergreen_repeat_days integer CHECK (evergreen_repeat_days IS NULL OR evergreen_repeat_days BETWEEN 7 AND 180),
  ADD COLUMN IF NOT EXISTS evergreen_remaining_cycles integer NOT NULL DEFAULT 0 CHECK (evergreen_remaining_cycles BETWEEN 0 AND 12),
  ADD COLUMN IF NOT EXISTS evergreen_source_id uuid REFERENCES public.content_items(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS content_items_evergreen_source_idx
  ON public.content_items (evergreen_source_id)
  WHERE evergreen_source_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS content_items_evergreen_active_idx
  ON public.content_items (brand_id, evergreen_enabled)
  WHERE evergreen_enabled = true;

-- Upgrade arstarcom_review_website_inquiry so accepted website inquiries automatically
-- establish next_action and a 24-hour follow-up task when auto_crm_followups is enabled.
CREATE OR REPLACE FUNCTION public.arstarcom_review_website_inquiry(
  p_brand uuid,
  p_inquiry uuid,
  p_user uuid,
  p_decision text
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  q record;
  existing uuid;
  new_lead uuid;
  matches int;
  v_auto_followup boolean;
  v_due_date date;
BEGIN
  IF p_decision IS NULL OR p_decision NOT IN ('accept', 'dismiss') THEN
    RETURN 'invalid';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.brands b
    JOIN public.workspace_members m ON m.workspace_id = b.workspace_id
    WHERE b.id = p_brand
      AND b.status <> 'archived'
      AND m.user_id = p_user
      AND m.role IN ('owner', 'admin')
  ) THEN
    RETURN 'unauthorized';
  END IF;

  SELECT * INTO q
  FROM public.brandmind_crm_website_inquiries
  WHERE brand_id = p_brand AND id = p_inquiry
  FOR UPDATE;

  IF NOT FOUND OR q.state <> 'new' THEN
    RETURN 'unavailable';
  END IF;

  IF p_decision = 'dismiss' THEN
    UPDATE public.brandmind_crm_website_inquiries
    SET state = 'dismissed', reviewed_by = p_user, reviewed_at = now()
    WHERE id = q.id;
    RETURN 'dismissed';
  END IF;

  PERFORM 1 FROM public.brands WHERE id = p_brand FOR UPDATE;
  SELECT count(*) INTO matches
  FROM public.brandmind_crm_leads
  WHERE brand_id = p_brand AND lower(btrim(email)) = q.email;
  IF matches > 1 THEN
    RETURN 'review_required';
  END IF;

  SELECT COALESCE((
    SELECT auto_crm_followups
    FROM public.arstar_brand_publishing_queues
    WHERE brand_id = p_brand
  ), true) INTO v_auto_followup;

  v_due_date := (now() AT TIME ZONE 'Africa/Kampala')::date + 1;

  SELECT id INTO existing
  FROM public.brandmind_crm_leads
  WHERE brand_id = p_brand AND lower(btrim(email)) = q.email
  LIMIT 1;

  IF existing IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.brandmind_crm_contact_events
      WHERE brand_id = p_brand AND lead_id = existing AND kind = 'opt_out'
    ) THEN
      RETURN 'opted_out';
    END IF;
    UPDATE public.brandmind_crm_website_inquiries
    SET state = 'accepted', lead_id = existing, reviewed_by = p_user, reviewed_at = now()
    WHERE id = q.id;
    IF v_auto_followup AND NOT EXISTS (
      SELECT 1 FROM public.brandmind_crm_followups
      WHERE brand_id = p_brand AND lead_id = existing AND status = 'open'
    ) THEN
      INSERT INTO public.brandmind_crm_followups (brand_id, lead_id, title, due_on, assigned_to, created_by)
      VALUES (p_brand, existing, left('Follow up website inquiry: ' || q.contact_name, 160), v_due_date, p_user, p_user);
    END IF;
    RETURN 'linked';
  END IF;

  INSERT INTO public.brandmind_crm_leads (
    brand_id, contact_name, email, company, source, stage, notes, next_action, created_by
  )
  VALUES (
    p_brand,
    q.contact_name,
    q.email,
    q.company,
    'website',
    'new',
    q.message,
    CASE WHEN v_auto_followup THEN 'Follow up on website inquiry within 24h' ELSE NULL END,
    p_user
  )
  RETURNING id INTO new_lead;

  UPDATE public.brandmind_crm_website_inquiries
  SET state = 'accepted', lead_id = new_lead, reviewed_by = p_user, reviewed_at = now()
  WHERE id = q.id;

  IF v_auto_followup THEN
    INSERT INTO public.brandmind_crm_followups (brand_id, lead_id, title, due_on, assigned_to, created_by)
    VALUES (p_brand, new_lead, left('Follow up website inquiry: ' || q.contact_name, 160), v_due_date, p_user, p_user);
  END IF;

  RETURN 'accepted';
END;
$$;

REVOKE ALL ON FUNCTION public.arstarcom_review_website_inquiry(uuid, uuid, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arstarcom_review_website_inquiry(uuid, uuid, uuid, text) TO service_role;
