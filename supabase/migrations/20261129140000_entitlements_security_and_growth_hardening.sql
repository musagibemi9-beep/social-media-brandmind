-- Phase 2-7 Hardening:
-- 1. Revoke PUBLIC/anon/authenticated EXECUTE leaks on SECURITY DEFINER billing/trigger functions.
-- 2. Enforce workspace membership + payment-status validation in arstar_plan_for / arstar_plan_limit / arstar_entitlement.
-- 3. Activate arstar_extension_grants inside arstar_plan_limit, arstar_entitlement, and social account slot triggers.
-- 4. Serialize arstar_consume with an advisory lock to prevent concurrent quota races.
-- 5. Close cross-workspace brand_id/workspace_id spoofing on arstar_* growth tables & add member policies for snapshots.
-- 6. Provide atomic server-verified RPCs for public page views, WhatsApp->CRM lead conversion, WhatsApp triage, and idea->draft promotion.

-- 1. Function privilege hardening (revoke implicit PUBLIC EXECUTE grants)
revoke all on function public.arstar_assert_entitlement(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.arstar_consume(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.arstar_usage_increment(uuid, text, date, integer) from public, anon, authenticated;
revoke all on function public.brandmind_flag_stale_publishing(interval) from public, anon, authenticated;
revoke all on function public.brandmind_guard_brand_slots() from public, anon, authenticated;
revoke all on function public.set_brand_identity_updated_at() from public, anon, authenticated;
revoke all on function public.set_content_items_updated_at() from public, anon, authenticated;

grant execute on function public.arstar_assert_entitlement(uuid, text, integer) to service_role;
grant execute on function public.arstar_consume(uuid, text, integer) to service_role;
grant execute on function public.arstar_usage_increment(uuid, text, date, integer) to service_role;
grant execute on function public.brandmind_flag_stale_publishing(interval) to service_role;

-- 2. Unified plan & extension-grant resolution
create or replace function public.arstar_plan_for(p_workspace_id uuid)
returns public.arstar_plans
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_status text;
  v_effective text := 'free';
  v_plan public.arstar_plans;
begin
  if (select auth.role()) = 'authenticated'
     and not public.is_workspace_member(p_workspace_id) then
    raise exception 'Not authorized for workspace.' using errcode = '42501';
  end if;

  select s.plan_key, s.payment_status
    into v_key, v_status
  from public.brandmind_workspace_subscriptions s
  where s.workspace_id = p_workspace_id
  limit 1;

  if v_key = 'legacy' then
    v_effective := 'legacy';
  elsif v_key in ('pro', 'plus', 'custom', 'reseller')
        and coalesce(v_status, 'not_configured') in ('active', 'trialing', 'grandfathered') then
    v_effective := v_key;
  elsif v_key = 'creator'
        and coalesce(v_status, 'not_configured') in ('active', 'trialing', 'grandfathered') then
    v_effective := 'pro';
  elsif v_key = 'studio'
        and coalesce(v_status, 'not_configured') in ('active', 'trialing', 'grandfathered') then
    v_effective := 'plus';
  else
    v_effective := 'free';
  end if;

  select * into v_plan from public.arstar_plans p where p.key = v_effective limit 1;
  if not found then
    select * into v_plan from public.arstar_plans p where p.key = 'free' limit 1;
  end if;
  return v_plan;
end;
$$;

create or replace function public.arstar_plan_limit(p_workspace_id uuid, p_metric text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan public.arstar_plans;
  v_base integer;
  v_ext_key text;
  v_extra integer := 0;
begin
  v_plan := public.arstar_plan_for(p_workspace_id);

  v_base := case p_metric
    when 'brands'       then v_plan.brand_limit
    when 'accounts'     then v_plan.account_limit
    when 'seats'        then v_plan.seat_limit
    when 'publications' then v_plan.publication_limit
    when 'ai_actions'   then v_plan.ai_action_limit
    when 'storage_mb'   then v_plan.storage_mb
    when 'reports'      then v_plan.report_run_limit
    when 'campaigns'    then v_plan.campaign_limit
    else null
  end;

  if v_base is null then
    return null;
  end if;

  v_ext_key := case p_metric
    when 'brands'       then 'brands'
    when 'accounts'     then 'socialAccounts'
    when 'seats'        then 'teamMembers'
    when 'publications' then 'publications'
    when 'ai_actions'   then 'aiActions'
    when 'storage_mb'   then 'storageMB'
    else null
  end;

  if v_ext_key is not null then
    select coalesce(sum(g.units), 0)::integer
      into v_extra
    from public.arstar_extension_grants g
    where g.workspace_id = p_workspace_id
      and g.extension_key = v_ext_key
      and g.revoked_at is null
      and g.starts_at <= now()
      and g.expires_at > now();
  end if;

  return v_base + coalesce(v_extra, 0);
end;
$$;

create or replace function public.arstar_usage_this_period(p_workspace_id uuid, p_metric text)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_used bigint := 0;
begin
  if (select auth.role()) = 'authenticated'
     and not public.is_workspace_member(p_workspace_id) then
    raise exception 'Not authorized for workspace.' using errcode = '42501';
  end if;

  select coalesce(u.used, 0)
    into v_used
  from public.arstar_usage_counters u
  where u.workspace_id = p_workspace_id
    and u.metric = p_metric
    and u.period_start = date_trunc('month', now())::date;

  return coalesce(v_used, 0);
end;
$$;

create or replace function public.arstar_entitlement(p_workspace_id uuid, p_feature text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan public.arstar_plans;
  v_flag boolean := false;
  v_ext_key text;
begin
  v_plan := public.arstar_plan_for(p_workspace_id);
  v_flag := coalesce((v_plan.feature_flags ->> p_feature), 'false')::boolean;
  if v_flag then
    return true;
  end if;

  v_ext_key := case p_feature
    when 'brand_brain' then 'advancedBrand'
    when 'campaigns' then 'campaigns'
    when 'crm' then 'crm'
    when 'approvals' then 'teamWorkflows'
    else p_feature
  end;

  return exists (
    select 1
    from public.arstar_extension_grants g
    where g.workspace_id = p_workspace_id
      and g.extension_key in (p_feature, v_ext_key)
      and g.revoked_at is null
      and g.starts_at <= now()
      and g.expires_at > now()
  );
end;
$$;

revoke all on function public.arstar_plan_for(uuid) from public, anon;
revoke all on function public.arstar_plan_limit(uuid, text) from public, anon;
revoke all on function public.arstar_usage_this_period(uuid, text) from public, anon;
revoke all on function public.arstar_entitlement(uuid, text) from public, anon;

grant execute on function public.arstar_plan_for(uuid) to authenticated, service_role;
grant execute on function public.arstar_plan_limit(uuid, text) to authenticated, service_role;
grant execute on function public.arstar_usage_this_period(uuid, text) to authenticated, service_role;
grant execute on function public.arstar_entitlement(uuid, text) to authenticated, service_role;

-- 3. Race-safe arstar_consume with advisory transaction lock
create or replace function public.arstar_consume(p_workspace_id uuid, p_metric text, p_qty integer default 1)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used bigint;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'arstar_consume requires a positive quantity';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('arstar_usage:' || p_workspace_id::text || ':' || p_metric)
  );

  perform public.arstar_assert_entitlement(p_workspace_id, p_metric, p_qty);

  insert into public.arstar_usage_counters (workspace_id, metric, period_start, used)
  values (p_workspace_id, p_metric, date_trunc('month', now())::date, p_qty)
  on conflict (workspace_id, metric, period_start)
    do update set used = public.arstar_usage_counters.used + excluded.used,
                  updated_at = now()
  returning used into v_used;

  return v_used;
end;
$$;

revoke all on function public.arstar_consume(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.arstar_consume(uuid, text, integer) to service_role;

-- 4. Unify social account slot guard with arstar_plan_limit + preserved grandfathered limits
create or replace function public.brandmind_guard_social_account_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_sub_plan text;
  v_sub_status text;
  v_sub_limit integer;
  v_plan_limit integer;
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

  select s.plan_key, s.payment_status, s.account_limit
    into v_sub_plan, v_sub_status, v_sub_limit
  from public.brandmind_workspace_subscriptions s
  where s.workspace_id = v_workspace;

  v_plan_limit := public.arstar_plan_limit(v_workspace, 'accounts');
  if v_plan_limit is null then
    return new;
  end if;

  if v_sub_plan = 'legacy' or coalesce(v_sub_status, 'not_configured') in ('active', 'trialing', 'grandfathered') then
    v_limit := greatest(coalesce(v_sub_limit, 4), v_plan_limit);
  else
    v_limit := v_plan_limit;
  end if;

  select count(*)::integer into v_count
    from public.social_accounts sa join public.brands b on sa.brand_id=b.id
    where b.workspace_id=v_workspace
    and coalesce(sa.metadata->>'brandmindArchived','false')<>'true'
    and (tg_op='INSERT' or sa.id<>new.id);

  if v_count >= v_limit then
    raise exception 'Social account limit reached for this workspace (%, plan limit %). Review plans before connecting more.',v_count,v_limit using errcode='23514';
  end if;
  return new;
end;
$$;

revoke all on function public.brandmind_guard_social_account_slots() from public, anon, authenticated;

-- 4b. Exclude archived brands and lock workspace row inside brandmind_guard_brand_slots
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
  if coalesce(new.status, 'active') = 'archived' then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.workspace_id = old.workspace_id and coalesce(old.status, 'active') <> 'archived' then
    return new;
  end if;

  perform 1 from public.workspaces w where w.id = new.workspace_id for update;

  v_limit := public.arstar_plan_limit(new.workspace_id, 'brands');
  if v_limit is null then return new; end if;

  select count(*)::integer into v_count
  from public.brands b
  where b.workspace_id = new.workspace_id
    and b.status <> 'archived'
    and (tg_op = 'INSERT' or b.id <> new.id);

  if v_count >= v_limit then
    raise exception 'This workspace has reached its brand limit (% of %).', v_count, v_limit
      using errcode = 'P0001', hint = 'Upgrade the plan or add a brand capacity extension.';
  end if;
  return new;
end;
$$;

revoke all on function public.brandmind_guard_brand_slots() from public, anon, authenticated;

-- 5. Close cross-workspace brand_id/workspace_id spoofing & archived-brand writes
drop policy if exists brandmind_crm_leads_update on public.brandmind_crm_leads;
create policy brandmind_crm_leads_update on public.brandmind_crm_leads
  for update to authenticated
  using (
    exists (
      select 1 from public.brands b
      where b.id = brandmind_crm_leads.brand_id
        and b.status <> 'archived'
        and public.is_workspace_member(b.workspace_id)
    )
  )
  with check (
    exists (
      select 1 from public.brands b
      where b.id = brandmind_crm_leads.brand_id
        and b.status <> 'archived'
        and public.is_workspace_member(b.workspace_id)
    )
  );

drop policy if exists arstar_ideas_member on public.arstar_ideas;
create policy arstar_ideas_member on public.arstar_ideas
  for all to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.brands b
      where b.id = arstar_ideas.brand_id and b.workspace_id = arstar_ideas.workspace_id
    )
  )
  with check (
    public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.brands b
      where b.id = arstar_ideas.brand_id
        and b.workspace_id = arstar_ideas.workspace_id
        and b.status <> 'archived'
    )
  );

drop policy if exists arstar_brand_kit_owner on public.arstar_brand_kit_pages;
create policy arstar_brand_kit_owner on public.arstar_brand_kit_pages
  for all to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.brands b
      where b.id = arstar_brand_kit_pages.brand_id and b.workspace_id = arstar_brand_kit_pages.workspace_id
    )
  )
  with check (
    public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.brands b
      where b.id = arstar_brand_kit_pages.brand_id
        and b.workspace_id = arstar_brand_kit_pages.workspace_id
        and b.status <> 'archived'
    )
  );

drop policy if exists arstar_link_pages_owner on public.arstar_link_pages;
create policy arstar_link_pages_owner on public.arstar_link_pages
  for all to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.brands b
      where b.id = arstar_link_pages.brand_id and b.workspace_id = arstar_link_pages.workspace_id
    )
  )
  with check (
    public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.brands b
      where b.id = arstar_link_pages.brand_id
        and b.workspace_id = arstar_link_pages.workspace_id
        and b.status <> 'archived'
    )
  );

drop policy if exists arstar_competitors_member on public.arstar_competitors;
create policy arstar_competitors_member on public.arstar_competitors
  for all to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.brands b
      where b.id = arstar_competitors.brand_id and b.workspace_id = arstar_competitors.workspace_id
    )
  )
  with check (
    public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.brands b
      where b.id = arstar_competitors.brand_id
        and b.workspace_id = arstar_competitors.workspace_id
        and b.status <> 'archived'
    )
  );

drop policy if exists arstar_competitor_snapshots_insert_member on public.arstar_competitor_snapshots;
create policy arstar_competitor_snapshots_insert_member on public.arstar_competitor_snapshots
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.arstar_competitors c
      join public.brands b on b.id = c.brand_id
      where c.id = competitor_id
        and b.workspace_id = c.workspace_id
        and b.status <> 'archived'
        and public.is_workspace_member(c.workspace_id)
    )
  );

drop policy if exists arstar_competitor_snapshots_delete_member on public.arstar_competitor_snapshots;
create policy arstar_competitor_snapshots_delete_member on public.arstar_competitor_snapshots
  for delete to authenticated
  using (
    exists (
      select 1
      from public.arstar_competitors c
      where c.id = competitor_id
        and public.is_workspace_member(c.workspace_id)
    )
  );

-- Allow workspace members to update WhatsApp conversation triage state (scoped columns only)
grant update (state, updated_at) on public.brandmind_whatsapp_conversations to authenticated;
drop policy if exists bm_wa_conversation_state_update on public.brandmind_whatsapp_conversations;
create policy bm_wa_conversation_state_update on public.brandmind_whatsapp_conversations
  for update to authenticated
  using (
    exists (
      select 1 from public.brands b
      where b.id = brandmind_whatsapp_conversations.brand_id
        and b.status <> 'archived'
        and public.is_workspace_member(b.workspace_id)
    )
  )
  with check (
    exists (
      select 1 from public.brands b
      where b.id = brandmind_whatsapp_conversations.brand_id
        and b.status <> 'archived'
        and public.is_workspace_member(b.workspace_id)
    )
  );

-- 6. Atomic workflow & growth loop RPCs
create or replace function public.arstar_increment_public_page_view(p_kind text, p_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_slug is null or btrim(p_slug) = '' then return; end if;
  if p_kind = 'link' then
    update public.arstar_link_pages
       set views = views + 1
     where slug = p_slug and is_public = true;
  elsif p_kind = 'brand_kit' then
    update public.arstar_brand_kit_pages
       set views = views + 1
     where slug = p_slug and is_public = true;
  end if;
end;
$$;

revoke all on function public.arstar_increment_public_page_view(text, text) from public;
grant execute on function public.arstar_increment_public_page_view(text, text) to anon, authenticated, service_role;

create or replace function public.arstar_convert_whatsapp_to_lead(
  p_brand uuid,
  p_conversation uuid,
  p_user uuid,
  p_contact_name text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.brandmind_whatsapp_conversations;
  v_existing_lead uuid;
  v_name text;
begin
  if (select auth.role()) = 'authenticated' and (select auth.uid()) is distinct from p_user then
    raise exception 'Actor mismatch.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.brands b
    where b.id = p_brand
      and b.status <> 'archived'
      and public.is_workspace_member(b.workspace_id)
  ) and (select auth.role()) is distinct from 'service_role' then
    raise exception 'Brand not authorized or archived.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.brands b
    join public.workspace_members m on m.workspace_id = b.workspace_id
    where b.id = p_brand and b.status <> 'archived' and m.user_id = p_user
  ) then
    raise exception 'User does not belong to brand workspace.' using errcode = '42501';
  end if;

  select * into v_conv
  from public.brandmind_whatsapp_conversations
  where id = p_conversation and brand_id = p_brand
  for update;

  if not found then
    raise exception 'Conversation unavailable.' using errcode = 'P0002';
  end if;

  select l.lead_id into v_existing_lead
  from public.brandmind_whatsapp_conversation_leads l
  where l.conversation_id = v_conv.id and l.brand_id = p_brand
  limit 1;

  if v_existing_lead is not null then
    return v_existing_lead;
  end if;

  select id into v_existing_lead
  from public.brandmind_crm_leads
  where brand_id = p_brand and phone = v_conv.customer_wa_id
  limit 1;

  if v_existing_lead is null then
    v_name := coalesce(
      nullif(btrim(p_contact_name), ''),
      nullif(btrim(v_conv.customer_display_name), ''),
      'WhatsApp +' || v_conv.customer_wa_id
    );
    if char_length(v_name) < 2 then
      v_name := 'WhatsApp Customer';
    end if;
    v_name := left(v_name, 140);

    insert into public.brandmind_crm_leads (
      brand_id, contact_name, phone, source, stage, notes, created_by
    ) values (
      p_brand,
      v_name,
      v_conv.customer_wa_id,
      'social',
      'new',
      nullif(left(btrim(coalesce(p_notes, '')), 3000), ''),
      p_user
    )
    returning id into v_existing_lead;
  end if;

  insert into public.brandmind_whatsapp_conversation_leads (
    conversation_id, brand_id, connection_id, lead_id
  ) values (
    v_conv.id, v_conv.brand_id, v_conv.connection_id, v_existing_lead
  )
  on conflict (conversation_id, lead_id) do nothing;

  return v_existing_lead;
end;
$$;

revoke all on function public.arstar_convert_whatsapp_to_lead(uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.arstar_convert_whatsapp_to_lead(uuid, uuid, uuid, text, text) to authenticated, service_role;

create or replace function public.arstar_promote_idea_to_draft(
  p_brand uuid,
  p_idea uuid,
  p_content uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ws uuid;
begin
  select b.workspace_id into v_ws
  from public.brands b
  where b.id = p_brand and b.status <> 'archived';

  if v_ws is null then
    raise exception 'Brand unavailable.' using errcode = '42501';
  end if;

  if (select auth.role()) = 'authenticated' and not public.is_workspace_member(v_ws) then
    raise exception 'Not authorized.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.content_items c
    where c.id = p_content and c.brand_id = p_brand
  ) then
    raise exception 'Draft content not found for brand.' using errcode = 'P0002';
  end if;

  update public.arstar_ideas
     set status = 'used',
         used_content_id = p_content,
         updated_at = now()
   where id = p_idea and brand_id = p_brand;

  return found;
end;
$$;

revoke all on function public.arstar_promote_idea_to_draft(uuid, uuid, uuid) from public, anon;
grant execute on function public.arstar_promote_idea_to_draft(uuid, uuid, uuid) to authenticated, service_role;

create or replace function public.arstar_workspace_storage_bytes(p_workspace_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_bytes bigint := 0;
begin
  if (select auth.role()) = 'authenticated'
     and not public.is_workspace_member(p_workspace_id) then
    raise exception 'Not authorized for workspace.' using errcode = '42501';
  end if;

  begin
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
      into v_bytes
    from storage.objects o
    where o.bucket_id in ('brandmind-media', 'arstar-media-staging')
      and (
        (storage.foldername(o.name))[1] = p_workspace_id::text
        or exists (
          select 1 from public.brands b
          where b.workspace_id = p_workspace_id
            and b.id::text = (storage.foldername(o.name))[1]
        )
      );
  exception when insufficient_privilege or undefined_table then
    v_bytes := 0;
  end;

  return coalesce(v_bytes, 0);
end;
$$;

revoke all on function public.arstar_workspace_storage_bytes(uuid) from public, anon;
grant execute on function public.arstar_workspace_storage_bytes(uuid) to authenticated, service_role;
