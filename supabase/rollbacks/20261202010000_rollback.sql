-- Rollback for 20261202010000_phase6_automation_concurrency_and_security.sql

DROP FUNCTION IF EXISTS public.arstar_cancel_evergreen_automation(uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.arstar_clone_evergreen_cycle(uuid, timestamptz[], integer);
DROP FUNCTION IF EXISTS public.arstar_queue_content_atomic(uuid, uuid, uuid, jsonb, uuid[], timestamptz[], boolean, integer, integer);

DROP INDEX IF EXISTS public.content_targets_queued_slot_lookup_idx;
DROP INDEX IF EXISTS public.content_items_one_active_evergreen_cycle_idx;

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
