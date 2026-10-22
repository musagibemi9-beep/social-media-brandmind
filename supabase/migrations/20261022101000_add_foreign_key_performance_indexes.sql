-- Add indexes for foreign-key columns flagged by the Supabase performance advisor.
-- These are additive; no rows or existing indexes are removed.

create index if not exists brand_assets_created_by_fk_idx on public.brand_assets (created_by);
create index if not exists brand_brain_analysis_runs_created_by_fk_idx on public.brand_brain_analysis_runs (created_by);
create index if not exists brand_discovery_runs_created_by_fk_idx on public.brand_discovery_runs (created_by);
create index if not exists brand_knowledge_created_by_fk_idx on public.brand_knowledge (created_by);
create index if not exists brands_created_by_fk_idx on public.brands (created_by);
create index if not exists content_items_created_by_fk_idx on public.content_items (created_by);
create index if not exists content_learning_signals_content_id_fk_idx on public.content_learning_signals (content_id);
create index if not exists content_targets_social_account_id_fk_idx on public.content_targets (social_account_id);
create index if not exists oauth_authorization_codes_client_id_fk_idx on public.oauth_authorization_codes (client_id);
create index if not exists social_connection_candidates_user_id_fk_idx on public.social_connection_candidates (user_id);
create index if not exists social_oauth_states_brand_id_fk_idx on public.social_oauth_states (brand_id);
create index if not exists social_oauth_states_user_id_fk_idx on public.social_oauth_states (user_id);
create index if not exists social_post_metrics_content_target_id_fk_idx on public.social_post_metrics (content_target_id);
create index if not exists workspace_members_user_id_fk_idx on public.workspace_members (user_id);
create index if not exists workspaces_owner_id_fk_idx on public.workspaces (owner_id);
