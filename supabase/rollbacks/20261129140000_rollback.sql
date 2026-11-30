-- Complete rollback procedure for:
--   supabase/migrations/20261129140000_entitlements_security_and_growth_hardening.sql
--
-- Restores the database schema, functions, triggers, and RLS policies to the
-- exact state immediately following 20261129120000_fix_needs_review_recovery_and_privilege_hardening.sql.
-- Safe to run inside an explicit transaction (BEGIN; ... COMMIT;).
-- After executing, delete the migration record from supabase_migrations.schema_migrations
-- ONLY when rolling back in a controlled target environment:
--   delete from supabase_migrations.schema_migrations where version = '20261129140000';

begin;

-- 1. Drop new RPCs and abuse-guard tables introduced in 20261129140000
drop function if exists public.arstar_workspace_storage_bytes(uuid);
drop function if exists public.arstar_promote_idea_to_draft(uuid, uuid, uuid);
drop function if exists public.arstar_convert_whatsapp_to_lead(uuid, uuid, uuid, text, text);
drop function if exists public.arstar_increment_public_page_view(text, text, text);

drop table if exists public.arstar_public_view_dedup;
drop table if exists public.arstar_public_view_rate;

-- 2. Revert WhatsApp conversation triage policy & column update grant
drop policy if exists bm_wa_conversation_state_update on public.brandmind_whatsapp_conversations;
revoke update (state, updated_at) on public.brandmind_whatsapp_conversations from authenticated;

-- 3. Revert snapshot insert/delete policies and cross-workspace policy tightening
drop policy if exists arstar_competitor_snapshots_insert_member on public.arstar_competitor_snapshots;
drop policy if exists arstar_competitor_snapshots_delete_member on public.arstar_competitor_snapshots;

drop policy if exists brandmind_crm_leads_update on public.brandmind_crm_leads;
create policy brandmind_crm_leads_update on public.brandmind_crm_leads
  for update to authenticated
  using (exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id)))
  with check (exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id)));

drop policy if exists arstar_ideas_member on public.arstar_ideas;
create policy arstar_ideas_member on public.arstar_ideas
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists arstar_brand_kit_owner on public.arstar_brand_kit_pages;
create policy arstar_brand_kit_owner on public.arstar_brand_kit_pages
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists arstar_brand_kit_public_read on public.arstar_brand_kit_pages;
create policy arstar_brand_kit_public_read on public.arstar_brand_kit_pages
  for select to anon using (is_public = true);

drop policy if exists arstar_link_pages_owner on public.arstar_link_pages;
create policy arstar_link_pages_owner on public.arstar_link_pages
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists arstar_link_pages_public_read on public.arstar_link_pages;
create policy arstar_link_pages_public_read on public.arstar_link_pages
  for select to anon using (is_public = true);

drop policy if exists arstar_competitors_member on public.arstar_competitors;
create policy arstar_competitors_member on public.arstar_competitors
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- 4. Restore prior trigger guard functions (from 20261113090000 and 20261127103910)
create or replace function public.brandmind_guard_social_account_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_limit integer;
  v_count integer;
begin
  if coalesce(new.metadata->>'brandmindArchived','false')='true' then return new; end if;
  if tg_op='UPDATE'
     and new.brand_id=old.brand_id
     and coalesce(new.metadata->>'brandmindArchived','false')=
         coalesce(old.metadata->>'brandmindArchived','false')
  then return new; end if;
  if tg_op='INSERT' and exists(
    select 1 from public.social_accounts sa where sa.brand_id=new.brand_id
    and sa.platform=new.platform and sa.provider_account_id=new.provider_account_id
  ) then return new; end if;
  select b.workspace_id into v_workspace from public.brands b where b.id=new.brand_id;
  if v_workspace is null then raise exception 'Unknown workspace for social destination' using errcode='23503'; end if;
  perform 1 from public.workspaces w where w.id=v_workspace for update;
  select s.account_limit into v_limit
    from public.brandmind_workspace_subscriptions s where s.workspace_id=v_workspace;
  v_limit:=coalesce(v_limit,3);
  select count(*)::integer into v_count
    from public.social_accounts sa join public.brands b on sa.brand_id=b.id
    where b.workspace_id=v_workspace
    and coalesce(sa.metadata->>'brandmindArchived','false')<>'true'
    and (tg_op='INSERT' or sa.id<>new.id);
  if v_count>=v_limit then
    raise exception 'Social account limit reached for this workspace (%, plan limit %). Review plans before connecting more.',v_count,v_limit using errcode='23514';
  end if;
  return new;
end;
$$;

revoke all on function public.brandmind_guard_social_account_slots() from public, anon, authenticated;

create or replace function public.brandmind_guard_brand_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_count integer;
begin
  v_limit := public.arstar_plan_limit(new.workspace_id, 'brands');
  if v_limit is null then return new; end if;
  select count(*) into v_count from public.brands where workspace_id = new.workspace_id;
  if v_count >= v_limit then
    raise exception 'This workspace has reached its brand limit (% of %).', v_count, v_limit
      using errcode = 'P0001', hint = 'Upgrade the plan to add more brands.';
  end if;
  return new;
end;
$$;

-- 5. Restore prior entitlement & usage functions (from 20261127103904)
create or replace function public.arstar_plan_for(p_workspace_id uuid)
returns public.arstar_plans
language sql stable security definer set search_path = ''
as $$
  select p.* from public.brandmind_workspace_subscriptions s
    join public.arstar_plans p on p.key = coalesce(s.plan_key, 'free')
   where s.workspace_id = p_workspace_id limit 1;
$$;

create or replace function public.arstar_plan_limit(p_workspace_id uuid, p_metric text)
returns integer
language sql stable security definer set search_path = ''
as $$
  select case p_metric
           when 'brands'       then (public.arstar_plan_for(p_workspace_id)).brand_limit
           when 'accounts'     then (public.arstar_plan_for(p_workspace_id)).account_limit
           when 'seats'        then (public.arstar_plan_for(p_workspace_id)).seat_limit
           when 'publications' then (public.arstar_plan_for(p_workspace_id)).publication_limit
           when 'ai_actions'   then (public.arstar_plan_for(p_workspace_id)).ai_action_limit
           when 'storage_mb'   then (public.arstar_plan_for(p_workspace_id)).storage_mb
           when 'reports'      then (public.arstar_plan_for(p_workspace_id)).report_run_limit
           when 'campaigns'    then (public.arstar_plan_for(p_workspace_id)).campaign_limit
           else null end;
$$;

create or replace function public.arstar_usage_this_period(p_workspace_id uuid, p_metric text)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce(used,0) from public.arstar_usage_counters
   where workspace_id = p_workspace_id and metric = p_metric
     and period_start = date_trunc('month', now())::date;
$$;

create or replace function public.arstar_entitlement(p_workspace_id uuid, p_feature text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((public.arstar_plan_for(p_workspace_id)).feature_flags ->> p_feature, 'false')::boolean;
$$;

create or replace function public.arstar_consume(p_workspace_id uuid, p_metric text, p_qty integer default 1)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_used bigint;
begin
  perform public.arstar_assert_entitlement(p_workspace_id, p_metric, p_qty);
  insert into public.arstar_usage_counters (workspace_id, metric, period_start, used)
  values (p_workspace_id, p_metric, date_trunc('month', now())::date, p_qty)
  on conflict (workspace_id, metric, period_start)
    do update set used = public.arstar_usage_counters.used + excluded.used, updated_at = now()
  returning used into v_used;
  return v_used;
end;
$$;

grant execute on function public.arstar_plan_for(uuid) to authenticated;
grant execute on function public.arstar_plan_limit(uuid, text) to authenticated;
grant execute on function public.arstar_usage_this_period(uuid, text) to authenticated;
grant execute on function public.arstar_entitlement(uuid, text) to authenticated;
revoke all on function public.arstar_assert_entitlement(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.arstar_consume(uuid, text, integer) from public, anon, authenticated;

commit;
