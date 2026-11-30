-- Workstream C (P2): Covering indexes for all remaining unindexed foreign keys,
-- O(1) SHA-256 asset deduplication lookup index, expiry pruning indexes, and
-- service-role cleanup helper for expired transient OAuth states/candidates
-- and timed-out website discovery runs.

-- 1. Covering indexes for foreign keys across public schema (38 FKs)
CREATE INDEX IF NOT EXISTS arstar_brand_kit_pages_workspace_id_idx
  ON public.arstar_brand_kit_pages (workspace_id);

CREATE INDEX IF NOT EXISTS arstar_canva_connections_workspace_id_idx
  ON public.arstar_canva_connections (workspace_id);

CREATE INDEX IF NOT EXISTS arstar_competitor_snapshots_competitor_id_idx
  ON public.arstar_competitor_snapshots (competitor_id);

CREATE INDEX IF NOT EXISTS arstar_competitors_workspace_id_idx
  ON public.arstar_competitors (workspace_id);

CREATE INDEX IF NOT EXISTS arstar_drive_connections_workspace_id_idx
  ON public.arstar_drive_connections (workspace_id);

CREATE INDEX IF NOT EXISTS arstar_ideas_created_by_idx
  ON public.arstar_ideas (created_by);

CREATE INDEX IF NOT EXISTS arstar_ideas_used_content_id_idx
  ON public.arstar_ideas (used_content_id);

CREATE INDEX IF NOT EXISTS arstar_ideas_workspace_id_idx
  ON public.arstar_ideas (workspace_id);

CREATE INDEX IF NOT EXISTS arstar_link_pages_brand_id_idx
  ON public.arstar_link_pages (brand_id);

CREATE INDEX IF NOT EXISTS arstar_link_pages_workspace_id_idx
  ON public.arstar_link_pages (workspace_id);

CREATE INDEX IF NOT EXISTS arstar_onedrive_connections_workspace_id_idx
  ON public.arstar_onedrive_connections (workspace_id);

CREATE INDEX IF NOT EXISTS arstar_reseller_orgs_owner_id_idx
  ON public.arstar_reseller_orgs (owner_id);

CREATE INDEX IF NOT EXISTS brandmind_crm_contact_events_created_by_idx
  ON public.brandmind_crm_contact_events (created_by);

CREATE INDEX IF NOT EXISTS brandmind_crm_contact_events_lead_brand_idx
  ON public.brandmind_crm_contact_events (lead_id, brand_id);

CREATE INDEX IF NOT EXISTS brandmind_crm_email_drafts_created_by_idx
  ON public.brandmind_crm_email_drafts (created_by);

CREATE INDEX IF NOT EXISTS brandmind_crm_email_drafts_lead_brand_idx
  ON public.brandmind_crm_email_drafts (lead_id, brand_id);

CREATE INDEX IF NOT EXISTS brandmind_crm_followups_assigned_to_idx
  ON public.brandmind_crm_followups (assigned_to);

CREATE INDEX IF NOT EXISTS brandmind_crm_followups_created_by_idx
  ON public.brandmind_crm_followups (created_by);

CREATE INDEX IF NOT EXISTS brandmind_crm_leads_created_by_idx
  ON public.brandmind_crm_leads (created_by);

CREATE INDEX IF NOT EXISTS brandmind_crm_website_inquiries_lead_brand_idx
  ON public.brandmind_crm_website_inquiries (lead_id, brand_id);

CREATE INDEX IF NOT EXISTS brandmind_crm_website_inquiries_reviewed_by_idx
  ON public.brandmind_crm_website_inquiries (reviewed_by);

CREATE INDEX IF NOT EXISTS brandmind_crm_website_keys_created_by_idx
  ON public.brandmind_crm_website_keys (created_by);

CREATE INDEX IF NOT EXISTS brandmind_integration_requests_user_id_idx
  ON public.brandmind_integration_requests (user_id);

CREATE INDEX IF NOT EXISTS brandmind_upgrade_requests_user_id_idx
  ON public.brandmind_upgrade_requests (user_id);

CREATE INDEX IF NOT EXISTS brandmind_whatsapp_connections_onboarded_by_idx
  ON public.brandmind_whatsapp_connections (onboarded_by);

CREATE INDEX IF NOT EXISTS bm_wa_conversation_leads_lead_brand_idx
  ON public.brandmind_whatsapp_conversation_leads (lead_id, brand_id);

CREATE INDEX IF NOT EXISTS bm_wa_conversation_leads_conv_brand_conn_idx
  ON public.brandmind_whatsapp_conversation_leads (conversation_id, brand_id, connection_id);

CREATE INDEX IF NOT EXISTS bm_wa_conversations_conn_brand_idx
  ON public.brandmind_whatsapp_conversations (connection_id, brand_id);

CREATE INDEX IF NOT EXISTS bm_wa_conversations_assigned_to_idx
  ON public.brandmind_whatsapp_conversations (assigned_to);

CREATE INDEX IF NOT EXISTS bm_wa_inbound_events_conn_brand_idx
  ON public.brandmind_whatsapp_inbound_events (connection_id, brand_id);

CREATE INDEX IF NOT EXISTS bm_wa_messages_conv_brand_conn_idx
  ON public.brandmind_whatsapp_messages (conversation_id, brand_id, connection_id);

CREATE INDEX IF NOT EXISTS bm_wa_signup_sessions_brand_id_idx
  ON public.brandmind_whatsapp_signup_sessions (brand_id);

CREATE INDEX IF NOT EXISTS bm_wa_signup_sessions_initiated_by_idx
  ON public.brandmind_whatsapp_signup_sessions (initiated_by);

CREATE INDEX IF NOT EXISTS design_studio_projects_brand_id_idx
  ON public.design_studio_projects (brand_id);

CREATE INDEX IF NOT EXISTS publishing_manual_resolutions_content_id_idx
  ON public.publishing_manual_resolutions (content_id);

CREATE INDEX IF NOT EXISTS publishing_manual_resolutions_resolved_by_idx
  ON public.publishing_manual_resolutions (resolved_by);

CREATE INDEX IF NOT EXISTS publishing_visibility_checks_checked_by_idx
  ON public.publishing_visibility_checks (checked_by);

CREATE INDEX IF NOT EXISTS workspaces_reseller_org_id_idx
  ON public.workspaces (reseller_org_id);

CREATE INDEX IF NOT EXISTS brand_brain_analysis_runs_brand_id_fk_idx
  ON public.brand_brain_analysis_runs (brand_id);

CREATE INDEX IF NOT EXISTS content_learning_signals_brand_id_fk_idx
  ON public.content_learning_signals (brand_id);

CREATE INDEX IF NOT EXISTS social_post_metrics_social_account_id_fk_idx
  ON public.social_post_metrics (social_account_id);

DO $$
BEGIN
  IF to_regclass('public.content_drafts') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS content_drafts_created_by_fk_idx
      ON public.content_drafts (created_by);
  END IF;
END $$;

-- 2. Functional index for SHA-256 brand media deduplication & expiry cleanup scans
CREATE INDEX IF NOT EXISTS brand_assets_brand_sha256_idx
  ON public.brand_assets (brand_id, ((metadata ->> 'sha256')))
  WHERE metadata ? 'sha256';

CREATE INDEX IF NOT EXISTS social_connection_candidates_expires_at_idx
  ON public.social_connection_candidates (expires_at)
  WHERE selected_at IS NULL;

-- 3. Service-role-only transient state & stale discovery run hygiene function
CREATE OR REPLACE FUNCTION public.arstar_cleanup_stale_auth_and_discovery()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_oauth_deleted integer := 0;
  v_candidates_deleted integer := 0;
  v_discovery_failed integer := 0;
BEGIN
  DELETE FROM public.social_oauth_states
  WHERE expires_at < now() - interval '24 hours';
  GET DIAGNOSTICS v_oauth_deleted = ROW_COUNT;

  DELETE FROM public.social_connection_candidates
  WHERE expires_at < now() - interval '24 hours'
    AND selected_at IS NULL;
  GET DIAGNOSTICS v_candidates_deleted = ROW_COUNT;

  UPDATE public.brand_discovery_runs
  SET status = 'failed',
      error_summary = COALESCE(error_summary, 'Discovery crawl exceeded 30 minute runtime ceiling.'),
      completed_at = now()
  WHERE status = 'running'
    AND created_at < now() - interval '30 minutes';
  GET DIAGNOSTICS v_discovery_failed = ROW_COUNT;

  RETURN jsonb_build_object(
    'deleted_oauth_states', v_oauth_deleted,
    'deleted_candidates', v_candidates_deleted,
    'failed_stale_discovery_runs', v_discovery_failed
  );
END;
$$;

REVOKE ALL ON FUNCTION public.arstar_cleanup_stale_auth_and_discovery() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arstar_cleanup_stale_auth_and_discovery() TO service_role;
