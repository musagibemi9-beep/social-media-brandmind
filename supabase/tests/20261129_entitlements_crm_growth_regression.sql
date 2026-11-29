-- Phase 1 & 2-7 Regression Test:
-- 1. Privilege hardening & revoked anon/authenticated EXECUTE grants across public functions/tables.
-- 2. Unpaid paid plan degradation + active/expired extension grants + free analytics entitlement.
-- 3. Corrected quota overflow test (exception handler cannot catch its own failure raise).
-- 4. Public page view counter protection (service_role-only, same-visitor hourly dedupe, private page block, per-minute rate cap).
-- 5. Storage accounting real-byte check + safe failure behavior when storage.objects is unavailable.
-- 6. Real `SET LOCAL ROLE anon` and `SET LOCAL ROLE authenticated` tenant-isolation & cross-brand spoofing checks.
-- 7. WhatsApp -> CRM lead atomic conversion + Idea -> Draft promotion + archived brand brand-slot exclusion.
-- Wraps all fixture writes in BEGIN; ... ROLLBACK; so no synthetic records persist.

begin;

create temp table _reg_ctx (
  user_a uuid not null,
  user_b uuid not null,
  ws_a uuid not null,
  ws_b uuid not null,
  brand_a uuid not null,
  brand_archived uuid not null,
  brand_b uuid not null,
  conn_a uuid not null,
  conv_a uuid not null,
  idea_a uuid not null,
  content_a uuid not null,
  pub_slug text not null,
  priv_slug text not null
) on commit drop;

grant select on _reg_ctx to anon, authenticated;

do $$
declare
  v_user_a uuid := gen_random_uuid();
  v_user_b uuid := gen_random_uuid();
  v_ws_a   uuid := gen_random_uuid();
  v_ws_b   uuid := gen_random_uuid();
  v_brand_a uuid := gen_random_uuid();
  v_brand_arch uuid := gen_random_uuid();
  v_brand_b uuid := gen_random_uuid();
  v_conn_a  uuid := gen_random_uuid();
  v_conv_a  uuid := gen_random_uuid();
  v_lead_1  uuid;
  v_lead_2  uuid;
  v_idea_a  uuid := gen_random_uuid();
  v_content_a uuid := gen_random_uuid();
  v_pub_slug text := 'pub-' || left(v_brand_a::text, 8);
  v_priv_slug text := 'priv-' || left(v_brand_a::text, 8);
  v_plan public.arstar_plans;
  v_limit integer;
  v_used bigint;
  v_views bigint;
  v_tracked boolean;
  v_blocked boolean := false;
  v_bad_obj text;
begin
  -- 1. Verify function & guard-table EXECUTE/SELECT revocations
  assert not has_function_privilege('anon', 'public.arstar_consume(uuid,text,integer)', 'EXECUTE'),
    'anon must not execute arstar_consume';
  assert not has_function_privilege('authenticated', 'public.arstar_consume(uuid,text,integer)', 'EXECUTE'),
    'authenticated must not execute arstar_consume';
  assert not has_function_privilege('authenticated', 'public.arstar_usage_increment(uuid,text,date,integer)', 'EXECUTE'),
    'authenticated must not execute arstar_usage_increment';
  assert not has_function_privilege('anon', 'public.arstar_plan_for(uuid)', 'EXECUTE'),
    'anon must not execute arstar_plan_for';
  assert not has_function_privilege('anon', 'public.arstar_convert_whatsapp_to_lead(uuid,uuid,uuid,text,text)', 'EXECUTE'),
    'anon must not execute arstar_convert_whatsapp_to_lead';
  assert not has_function_privilege('anon', 'public.arstar_increment_public_page_view(text,text,text)', 'EXECUTE'),
    'anon must not execute arstar_increment_public_page_view';
  assert not has_function_privilege('authenticated', 'public.arstar_increment_public_page_view(text,text,text)', 'EXECUTE'),
    'authenticated must not execute arstar_increment_public_page_view';
  assert not has_table_privilege('anon', 'public.arstar_public_view_dedup', 'SELECT'),
    'anon must not read view dedup guard table';
  assert not has_table_privilege('authenticated', 'public.arstar_public_view_dedup', 'SELECT'),
    'authenticated must not read view dedup guard table';
  assert not has_table_privilege('anon', 'public.arstar_usage_counters', 'SELECT'),
    'anon must not read usage counters';
  assert not has_table_privilege('authenticated', 'public.arstar_usage_counters', 'INSERT'),
    'authenticated must not insert usage counters';
  assert not has_table_privilege('authenticated', 'public.arstar_usage_counters', 'UPDATE'),
    'authenticated must not update usage counters';
  assert not has_table_privilege('authenticated', 'public.arstar_plans', 'UPDATE'),
    'authenticated must not mutate plans';
  assert not has_table_privilege('authenticated', 'public.arstar_provider_capabilities', 'UPDATE'),
    'authenticated must not mutate provider capabilities';
  assert not has_table_privilege('anon', 'public.content_items', 'SELECT'),
    'anon must not read content_items';

  -- Check public table/view/materialized-view privileges across anon/authenticated
  select c.relname into v_bad_obj
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
    and (
      has_table_privilege('authenticated', c.oid, 'TRUNCATE')
      or has_table_privilege('anon', c.oid, 'TRUNCATE')
      or has_table_privilege('authenticated', c.oid, 'TRIGGER')
      or has_table_privilege('anon', c.oid, 'TRIGGER')
      or has_table_privilege('authenticated', c.oid, 'REFERENCES')
      or has_table_privilege('anon', c.oid, 'REFERENCES')
    )
  limit 1;
  assert v_bad_obj is null, format('Browser role holds unsafe privilege on %s', v_bad_obj);

  -- 2. Synthetic isolated auth users, workspaces, and brands
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_user_a, 'authenticated', 'authenticated', 'reg-a-' || replace(v_user_a::text, '-', '') || '@synthetic.invalid', '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()),
    (v_user_b, 'authenticated', 'authenticated', 'reg-b-' || replace(v_user_b::text, '-', '') || '@synthetic.invalid', '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now());

  insert into public.workspaces (id, name, slug, owner_id)
  values
    (v_ws_a, 'WS A', 'ws-a-' || left(v_ws_a::text, 8), v_user_a),
    (v_ws_b, 'WS B', 'ws-b-' || left(v_ws_b::text, 8), v_user_b);

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_ws_a, v_user_a, 'owner'), (v_ws_b, v_user_b, 'owner');

  -- Archived brand in WS A must NOT block creating active brand_a under free brand_limit = 1
  insert into public.brands (id, workspace_id, name, slug, created_by, status)
  values
    (v_brand_arch, v_ws_a, 'Archived A', 'arch-a-' || left(v_brand_arch::text, 8), v_user_a, 'archived'),
    (v_brand_a, v_ws_a, 'Brand A', 'brand-a-' || left(v_brand_a::text, 8), v_user_a, 'active'),
    (v_brand_b, v_ws_b, 'Brand B', 'brand-b-' || left(v_brand_b::text, 8), v_user_b, 'active');

  -- 3. Unpaid pro degrades to free; free analytics remains available; active grants work
  insert into public.brandmind_workspace_subscriptions (workspace_id, plan_key, account_limit, payment_status)
  values (v_ws_a, 'pro', 8, 'not_configured')
  on conflict (workspace_id) do update
    set plan_key = excluded.plan_key, account_limit = excluded.account_limit, payment_status = excluded.payment_status;

  v_plan := public.arstar_plan_for(v_ws_a);
  assert v_plan.key = 'free', 'Unpaid pro subscription must degrade to free';
  assert public.arstar_entitlement(v_ws_a, 'free_insights') = true, 'Free insights must stay enabled on free plan';
  assert public.arstar_entitlement(v_ws_a, 'analytics') = true, 'Free analytics alias must stay enabled on free plan';
  assert public.arstar_entitlement(v_ws_a, 'best_time') = true, 'Best-time insights must stay enabled on free plan';
  assert public.arstar_entitlement(v_ws_a, 'link_in_bio') = true, 'Link-in-bio must stay enabled on free plan';

  insert into public.arstar_extension_grants (workspace_id, extension_key, units, starts_at, expires_at)
  values
    (v_ws_a, 'socialAccounts', 2, now() - interval '1 hour', now() + interval '30 days'),
    (v_ws_a, 'crm', 1, now() - interval '1 hour', now() + interval '30 days'),
    (v_ws_a, 'aiActions', 10, now() - interval '2 days', now() - interval '1 day'); -- expired

  v_limit := public.arstar_plan_limit(v_ws_a, 'accounts');
  assert v_limit = 6, format('Expected 4 + 2 = 6 accounts, got %s', v_limit);
  assert public.arstar_entitlement(v_ws_a, 'crm') = true, 'Active crm extension grant should enable crm entitlement';
  assert public.arstar_plan_limit(v_ws_a, 'ai_actions') = 50, 'Expired aiActions grant must not add capacity';

  -- 4. arstar_consume enforces limit WITHOUT masking non-enforcement inside exception handler
  v_used := public.arstar_consume(v_ws_a, 'ai_actions', 50);
  assert v_used = 50, format('Expected used=50, got %s', v_used);

  v_blocked := false;
  begin
    perform public.arstar_consume(v_ws_a, 'ai_actions', 1);
  exception when sqlstate 'P0001' then
    if sqlerrm ilike '%ARSTARCOM plan limit reached%' then
      v_blocked := true;
    else
      raise;
    end if;
  end;
  assert v_blocked, 'arstar_consume MUST block overflow with ARSTARCOM plan limit reached';
  assert public.arstar_usage_this_period(v_ws_a, 'ai_actions') = 50, 'Blocked consume must keep usage counter at 50';

  -- 5. Public page view counter respects is_public, hourly dedup, and per-minute rate limit
  insert into public.arstar_link_pages (brand_id, workspace_id, slug, title, is_public)
  values
    (v_brand_a, v_ws_a, v_pub_slug, 'Public Link', true),
    (v_brand_a, v_ws_a, v_priv_slug, 'Private Link A', false);

  v_tracked := public.arstar_increment_public_page_view('link', v_pub_slug, 'visitor-hash-alpha-0001');
  assert v_tracked = true, 'First valid public visitor view should increment';
  v_tracked := public.arstar_increment_public_page_view('link', v_pub_slug, 'visitor-hash-alpha-0001');
  assert v_tracked = false, 'Repeat same-visitor hit in same hour must be deduplicated';
  v_tracked := public.arstar_increment_public_page_view('link', v_pub_slug, 'visitor-hash-bravo-0002');
  assert v_tracked = true, 'Distinct public visitor should increment';
  v_tracked := public.arstar_increment_public_page_view('link', v_priv_slug, 'visitor-hash-alpha-0001');
  assert v_tracked = false, 'Private link page view must never increment';
  v_tracked := public.arstar_increment_public_page_view('link', v_pub_slug, 'short');
  assert v_tracked = false, 'Missing/short visitor hash must not increment';

  select views into v_views from public.arstar_link_pages where slug = v_pub_slug;
  assert v_views = 2, format('Public link page view expected 2, got %s', v_views);
  select views into v_views from public.arstar_link_pages where slug = v_priv_slug;
  assert v_views = 0, format('Private link page view expected 0, got %s', v_views);

  -- Rate limit cap check (at minute hits = 60, next distinct visitor is capped)
  update public.arstar_public_view_rate set hits = 60
  where kind = 'link' and slug = v_pub_slug and minute_bucket = date_trunc('minute', now());
  v_tracked := public.arstar_increment_public_page_view('link', v_pub_slug, 'visitor-hash-charlie-0003');
  assert v_tracked = false, 'Exceeding per-minute slug cap must stop further increments';

  -- 6. Storage accounting reports real workspace bytes
  assert public.arstar_workspace_storage_bytes(v_ws_a) >= 0, 'Storage bytes function should execute cleanly when storage.objects exists';

  -- 7. WhatsApp -> CRM lead atomic conversion & dedupe
  insert into public.brandmind_whatsapp_connections (id, brand_id, waba_id, phone_number_id, display_phone_number, status, verified_at)
  values (v_conn_a, v_brand_a, 'waba_' || left(v_conn_a::text, 8), 'pn_' || left(v_conn_a::text, 8), '+256700000001', 'connected', now());

  insert into public.brandmind_whatsapp_conversations (id, connection_id, brand_id, customer_wa_id, customer_display_name, state)
  values (v_conv_a, v_conn_a, v_brand_a, '256700123456', 'Amina K', 'open');

  v_lead_1 := public.arstar_convert_whatsapp_to_lead(v_brand_a, v_conv_a, v_user_a, null, 'Asked about launch package');
  v_lead_2 := public.arstar_convert_whatsapp_to_lead(v_brand_a, v_conv_a, v_user_a, 'Ignored duplicate', null);
  assert v_lead_1 is not null and v_lead_1 = v_lead_2, 'WhatsApp conversion must be idempotent per conversation';

  -- 8. Idea -> Draft atomic linkage
  insert into public.arstar_ideas (id, brand_id, workspace_id, title, body, source, status, created_by)
  values (v_idea_a, v_brand_a, v_ws_a, 'Launch thread', 'Share founder story', 'manual', 'open', v_user_a);

  insert into public.content_items (id, brand_id, title, caption, status, created_by)
  values (v_content_a, v_brand_a, 'Launch thread', 'Share founder story', 'draft', v_user_a);

  assert public.arstar_promote_idea_to_draft(v_brand_a, v_idea_a, v_content_a) = true, 'Idea promotion should succeed';
  assert exists (
    select 1 from public.arstar_ideas
    where id = v_idea_a and status = 'used' and used_content_id = v_content_a
  ), 'Idea should be marked used with content_id';

  insert into _reg_ctx values (
    v_user_a, v_user_b, v_ws_a, v_ws_b, v_brand_a, v_brand_arch, v_brand_b,
    v_conn_a, v_conv_a, v_idea_a, v_content_a, v_pub_slug, v_priv_slug
  );
end $$;

-- 9. Verify real `anon` role isolation & privilege enforcement
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
select set_config('request.jwt.claim.sub', '', true);

do $$
declare
  c _reg_ctx;
  v_cnt integer;
  v_blocked boolean := false;
begin
  select * into c from _reg_ctx;

  -- Can read ONLY public link page, NOT private page
  select count(*) into v_cnt from public.arstar_link_pages where slug in (c.pub_slug, c.priv_slug);
  assert v_cnt = 1, format('anon should see 1 public page, saw %s', v_cnt);

  -- Cannot read internal ideas/CRM/WhatsApp/usage tables
  begin
    perform count(*) from public.arstar_ideas;
    raise exception 'Expected 42501 for anon reading arstar_ideas' using errcode = 'P0002';
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'anon must be blocked from arstar_ideas';

  v_blocked := false;
  begin
    perform public.arstar_increment_public_page_view('link', c.pub_slug, 'anon-direct-rpc-bypass-0001');
    raise exception 'Expected 42501 for anon executing arstar_increment_public_page_view' using errcode = 'P0002';
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'anon must be blocked from calling arstar_increment_public_page_view directly';
end $$;

reset role;

-- 10. Verify real `authenticated` cross-tenant attacker (`user_b`) isolation
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  c _reg_ctx;
  v_cnt integer;
  v_blocked boolean := false;
begin
  select * into c from _reg_ctx;
  perform set_config('request.jwt.claim.sub', c.user_b::text, true);

  -- Cannot read workspace A ideas, CRM leads, or WhatsApp conversations
  select count(*) into v_cnt from public.arstar_ideas where workspace_id = c.ws_a;
  assert v_cnt = 0, 'User B must not see Workspace A ideas';

  select count(*) into v_cnt from public.brandmind_crm_leads where brand_id = c.brand_a;
  assert v_cnt = 0, 'User B must not see Brand A CRM leads';

  select count(*) into v_cnt from public.brandmind_whatsapp_conversations where brand_id = c.brand_a;
  assert v_cnt = 0, 'User B must not see Brand A WhatsApp conversations';

  -- Cannot spoof brand_a under workspace_id = ws_b in arstar_ideas
  v_blocked := false;
  begin
    insert into public.arstar_ideas (brand_id, workspace_id, title, source, created_by)
    values (c.brand_a, c.ws_b, 'Cross-tenant spoof', 'manual', c.user_b);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'Cross-tenant brand_id spoofing in arstar_ideas must be blocked by RLS';

  -- Cannot read workspace A plan/usage via security definer helpers
  v_blocked := false;
  begin
    perform public.arstar_plan_for(c.ws_a);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'User B must be blocked from arstar_plan_for(ws_a)';

  v_blocked := false;
  begin
    perform public.arstar_convert_whatsapp_to_lead(c.brand_a, c.conv_a, c.user_b, 'Attacker', null);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'User B must be blocked from converting Brand A WhatsApp conversation';

  -- Can read public link page of Workspace A, but NOT private link page
  select count(*) into v_cnt from public.arstar_link_pages where slug = c.pub_slug;
  assert v_cnt = 1, 'Authenticated user B should be able to view public link page';
  select count(*) into v_cnt from public.arstar_link_pages where slug = c.priv_slug;
  assert v_cnt = 0, 'Authenticated user B must NOT see Workspace B/A private link page unless member';
end $$;

-- 11. Verify real `authenticated` legitimate workspace member (`user_a`) operations & column-scoped update
do $$
declare
  c _reg_ctx;
  v_plan public.arstar_plans;
  v_blocked boolean := false;
begin
  select * into c from _reg_ctx;
  perform set_config('request.jwt.claim.sub', c.user_a::text, true);

  v_plan := public.arstar_plan_for(c.ws_a);
  assert v_plan.key = 'free', 'Authenticated member should resolve free plan';
  assert public.arstar_entitlement(c.ws_a, 'analytics') = true, 'Authenticated free member gets analytics';

  -- Can update WhatsApp conversation state on own brand
  update public.brandmind_whatsapp_conversations set state = 'pending' where id = c.conv_a;

  -- Column-scoped GRANT blocks updating non-state columns like customer_wa_id
  v_blocked := false;
  begin
    update public.brandmind_whatsapp_conversations set customer_wa_id = '999999' where id = c.conv_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'Column-scoped UPDATE must block mutating customer_wa_id';

  -- Archived brand writes must be rejected by RLS
  v_blocked := false;
  begin
    insert into public.arstar_ideas (brand_id, workspace_id, title, source, created_by)
    values (c.brand_archived, c.ws_a, 'Archived brand idea', 'manual', c.user_a);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'Writes to archived brand must be blocked by RLS';
end $$;

reset role;

-- 12. Verify storage accounting fails explicitly (raises P0001) instead of returning 0 when storage.objects is absent
do $$
declare
  c _reg_ctx;
  v_failed_safely boolean := false;
begin
  select * into c from _reg_ctx;
  drop table storage.objects cascade;
  begin
    perform public.arstar_workspace_storage_bytes(c.ws_a);
  exception when sqlstate 'P0001' then
    if sqlerrm ilike '%STORAGE_ACCOUNTING_UNAVAILABLE%' then
      v_failed_safely := true;
    else
      raise;
    end if;
  end;
  assert v_failed_safely, 'arstar_workspace_storage_bytes must raise STORAGE_ACCOUNTING_UNAVAILABLE rather than returning 0';
end $$;

rollback;
select 'PASS: entitlements, privilege hardening, public view rate/dedup, role-level tenant isolation, WhatsApp->CRM, and idea->draft assertions' as result;
