-- Rollback for 20261130101324_fk_indexes_asset_sha256_and_cleanup_hygiene.sql
-- (matches live supabase_migrations.schema_migrations version 20261130101324)

DROP FUNCTION IF EXISTS public.arstar_cleanup_stale_auth_and_discovery();

DROP INDEX IF EXISTS public.social_connection_candidates_expires_at_idx;
DROP INDEX IF EXISTS public.brand_assets_brand_sha256_idx;

DROP INDEX IF EXISTS public.content_drafts_created_by_fk_idx;
DROP INDEX IF EXISTS public.social_post_metrics_social_account_id_fk_idx;
DROP INDEX IF EXISTS public.content_learning_signals_brand_id_fk_idx;
DROP INDEX IF EXISTS public.brand_brain_analysis_runs_brand_id_fk_idx;
DROP INDEX IF EXISTS public.workspaces_reseller_org_id_idx;
DROP INDEX IF EXISTS public.publishing_visibility_checks_checked_by_idx;
DROP INDEX IF EXISTS public.publishing_manual_resolutions_resolved_by_idx;
DROP INDEX IF EXISTS public.publishing_manual_resolutions_content_id_idx;
DROP INDEX IF EXISTS public.design_studio_projects_brand_id_idx;
DROP INDEX IF EXISTS public.bm_wa_signup_sessions_initiated_by_idx;
DROP INDEX IF EXISTS public.bm_wa_signup_sessions_brand_id_idx;
DROP INDEX IF EXISTS public.bm_wa_messages_conv_brand_conn_idx;
DROP INDEX IF EXISTS public.bm_wa_inbound_events_conn_brand_idx;
DROP INDEX IF EXISTS public.bm_wa_conversations_assigned_to_idx;
DROP INDEX IF EXISTS public.bm_wa_conversations_conn_brand_idx;
DROP INDEX IF EXISTS public.bm_wa_conversation_leads_conv_brand_conn_idx;
DROP INDEX IF EXISTS public.bm_wa_conversation_leads_lead_brand_idx;
DROP INDEX IF EXISTS public.brandmind_whatsapp_connections_onboarded_by_idx;
DROP INDEX IF EXISTS public.brandmind_upgrade_requests_user_id_idx;
DROP INDEX IF EXISTS public.brandmind_integration_requests_user_id_idx;
DROP INDEX IF EXISTS public.brandmind_crm_website_keys_created_by_idx;
DROP INDEX IF EXISTS public.brandmind_crm_website_inquiries_reviewed_by_idx;
DROP INDEX IF EXISTS public.brandmind_crm_website_inquiries_lead_brand_idx;
DROP INDEX IF EXISTS public.brandmind_crm_leads_created_by_idx;
DROP INDEX IF EXISTS public.brandmind_crm_followups_created_by_idx;
DROP INDEX IF EXISTS public.brandmind_crm_followups_assigned_to_idx;
DROP INDEX IF EXISTS public.brandmind_crm_email_drafts_lead_brand_idx;
DROP INDEX IF EXISTS public.brandmind_crm_email_drafts_created_by_idx;
DROP INDEX IF EXISTS public.brandmind_crm_contact_events_lead_brand_idx;
DROP INDEX IF EXISTS public.brandmind_crm_contact_events_created_by_idx;
DROP INDEX IF EXISTS public.arstar_reseller_orgs_owner_id_idx;
DROP INDEX IF EXISTS public.arstar_onedrive_connections_workspace_id_idx;
DROP INDEX IF EXISTS public.arstar_link_pages_workspace_id_idx;
DROP INDEX IF EXISTS public.arstar_link_pages_brand_id_idx;
DROP INDEX IF EXISTS public.arstar_ideas_workspace_id_idx;
DROP INDEX IF EXISTS public.arstar_ideas_used_content_id_idx;
DROP INDEX IF EXISTS public.arstar_ideas_created_by_idx;
DROP INDEX IF EXISTS public.arstar_drive_connections_workspace_id_idx;
DROP INDEX IF EXISTS public.arstar_competitors_workspace_id_idx;
DROP INDEX IF EXISTS public.arstar_competitor_snapshots_competitor_id_idx;
DROP INDEX IF EXISTS public.arstar_canva_connections_workspace_id_idx;
DROP INDEX IF EXISTS public.arstar_brand_kit_pages_workspace_id_idx;
