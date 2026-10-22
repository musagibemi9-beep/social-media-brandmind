-- Optimize auth.uid() evaluation in existing RLS policies without changing their access rules.
-- Every policy retains the same table, command, roles, and membership predicates.

alter policy content_items_delete_member on public.content_items
  using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = (select auth.uid())));

alter policy content_items_insert_member on public.content_items
  with check (created_by = (select auth.uid()) and exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = (select auth.uid())));

alter policy content_items_select_member on public.content_items
  using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = (select auth.uid())));

alter policy content_items_update_member on public.content_items
  using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = (select auth.uid())))
  with check (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_items.brand_id and wm.user_id = (select auth.uid())));

alter policy content_learning_signals_workspace_read on public.content_learning_signals
  using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = content_learning_signals.brand_id and wm.user_id = (select auth.uid())));

alter policy content_targets_workspace_access on public.content_targets
  using (exists (select 1 from public.content_items ci join public.brands b on b.id = ci.brand_id join public.workspace_members wm on wm.workspace_id = b.workspace_id where ci.id = content_targets.content_id and wm.user_id = (select auth.uid())))
  with check (exists (select 1 from public.content_items ci join public.brands b on b.id = ci.brand_id join public.workspace_members wm on wm.workspace_id = b.workspace_id where ci.id = content_targets.content_id and wm.user_id = (select auth.uid())));

alter policy publishing_attempts_workspace_access on public.publishing_attempts
  using (exists (select 1 from public.content_targets ct join public.content_items ci on ci.id = ct.content_id join public.brands b on b.id = ci.brand_id join public.workspace_members wm on wm.workspace_id = b.workspace_id where ct.id = publishing_attempts.content_target_id and wm.user_id = (select auth.uid())))
  with check (exists (select 1 from public.content_targets ct join public.content_items ci on ci.id = ct.content_id join public.brands b on b.id = ci.brand_id join public.workspace_members wm on wm.workspace_id = b.workspace_id where ct.id = publishing_attempts.content_target_id and wm.user_id = (select auth.uid())));

alter policy social_accounts_workspace_read on public.social_accounts
  using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = social_accounts.brand_id and wm.user_id = (select auth.uid())));

alter policy social_accounts_workspace_write on public.social_accounts
  using (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = social_accounts.brand_id and wm.user_id = (select auth.uid())))
  with check (exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id = b.workspace_id where b.id = social_accounts.brand_id and wm.user_id = (select auth.uid())));

alter policy social_oauth_states_insert on public.social_oauth_states
  with check (user_id = (select auth.uid()));

alter policy social_oauth_states_owner on public.social_oauth_states
  using (user_id = (select auth.uid()));

alter policy social_oauth_states_update on public.social_oauth_states
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy social_post_metrics_workspace_read on public.social_post_metrics
  using (exists (select 1 from public.social_accounts sa join public.brands b on b.id = sa.brand_id join public.workspace_members wm on wm.workspace_id = b.workspace_id where sa.id = social_post_metrics.social_account_id and wm.user_id = (select auth.uid())));

alter policy social_connection_candidates_owner on public.social_connection_candidates
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
