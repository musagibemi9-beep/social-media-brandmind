-- Production advisor hardening:
-- 1. Add covering indexes for foreign keys used by learning/operational cleanup and joins.
-- 2. Remove the redundant social_accounts SELECT policy. The existing
--    social_accounts_workspace_write ALL policy uses the same tenant-membership
--    predicate and continues to protect SELECT/INSERT/UPDATE/DELETE.

create index if not exists brandmind_learning_events_content_item_id_fk_idx
  on public.brandmind_learning_events (content_item_id);

create index if not exists brandmind_learning_events_created_by_fk_idx
  on public.brandmind_learning_events (created_by);

create index if not exists operational_events_content_id_fk_idx
  on public.operational_events (content_id);

create index if not exists operational_events_social_account_id_fk_idx
  on public.operational_events (social_account_id);

create index if not exists operational_events_workspace_id_fk_idx
  on public.operational_events (workspace_id);

drop policy if exists social_accounts_workspace_read
  on public.social_accounts;
