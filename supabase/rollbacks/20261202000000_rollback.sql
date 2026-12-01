-- Rollback Phase 6 automation queues, evergreen columns, and CRM auto follow-up updates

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
    RETURN 'linked';
  END IF;

  INSERT INTO public.brandmind_crm_leads (brand_id, contact_name, email, company, source, stage, notes, created_by)
  VALUES (p_brand, q.contact_name, q.email, q.company, 'website', 'new', q.message, p_user)
  RETURNING id INTO new_lead;

  UPDATE public.brandmind_crm_website_inquiries
  SET state = 'accepted', lead_id = new_lead, reviewed_by = p_user, reviewed_at = now()
  WHERE id = q.id;

  RETURN 'accepted';
END;
$$;

REVOKE ALL ON FUNCTION public.arstarcom_review_website_inquiry(uuid, uuid, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arstarcom_review_website_inquiry(uuid, uuid, uuid, text) TO service_role;

DROP INDEX IF EXISTS public.content_items_evergreen_active_idx;
DROP INDEX IF EXISTS public.content_items_evergreen_source_idx;

ALTER TABLE public.content_items
  DROP COLUMN IF EXISTS evergreen_source_id,
  DROP COLUMN IF EXISTS evergreen_remaining_cycles,
  DROP COLUMN IF EXISTS evergreen_repeat_days,
  DROP COLUMN IF EXISTS evergreen_enabled;

DROP TABLE IF EXISTS public.arstar_brand_publishing_queues;
