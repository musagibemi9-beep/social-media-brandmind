-- Phase 2-7 Regression Test: Entitlements, Privilege Hardening, Growth RLS, and Atomic CRM/Idea RPCs.
-- Wraps all fixture writes in BEGIN; ... ROLLBACK; so no synthetic records persist.

begin;

do $$
declare
  v_user_a uuid := gen_random_uuid();
  v_user_b uuid := gen_random_uuid();
  v_ws_a   uuid := gen_random_uuid();
  v_ws_b   uuid := gen_random_uuid();
  v_brand_a uuid := gen_random_uuid();
  v_brand_b uuid := gen_random_uuid();
  v_conn_a  uuid := gen_random_uuid();
  v_conv_a  uuid := gen_random_uuid();
  v_lead_1  uuid;
  v_lead_2  uuid;
  v_idea_a  uuid := gen_random_uuid();
  v_content_a uuid := gen_random_uuid();
  v_plan public.arstar_plans;
  v_limit integer;
  v_used bigint;
  v_views bigint;
  v_blocked boolean := false;
begin
  -- 1. Verify function EXECUTE revocations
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

  -- 2. Synthetic users, workspaces, and brands
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_user_a, 'authenticated', 'authenticated', 'reg-a-' || replace(v_user_a::text, '-', '') || '@example.test', '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()),
    (v_user_b, 'authenticated', 'authenticated', 'reg-b-' || replace(v_user_b::text, '-', '') || '@example.test', '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now());

  insert into public.workspaces (id, name, slug, owner_id)
  values
    (v_ws_a, 'WS A', 'ws-a-' || left(v_ws_a::text, 8), v_user_a),
    (v_ws_b, 'WS B', 'ws-b-' || left(v_ws_b::text, 8), v_user_b);

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_ws_a, v_user_a, 'owner'), (v_ws_b, v_user_b, 'owner');

  insert into public.brands (id, workspace_id, name, slug, created_by, status)
  values
    (v_brand_a, v_ws_a, 'Brand A', 'brand-a-' || left(v_brand_a::text, 8), v_user_a, 'active'),
    (v_brand_b, v_ws_b, 'Brand B', 'brand-b-' || left(v_brand_b::text, 8), v_user_b, 'active');

  -- 3. Unpaid pro plan degrades safely to free
  insert into public.brandmind_workspace_subscriptions (workspace_id, plan_key, account_limit, payment_status)
  values (v_ws_a, 'pro', 8, 'not_configured')
  on conflict (workspace_id) do update
    set plan_key = excluded.plan_key, account_limit = excluded.account_limit, payment_status = excluded.payment_status;

  v_plan := public.arstar_plan_for(v_ws_a);
  assert v_plan.key = 'free', 'Unpaid pro subscription must degrade to free';

  -- Active extension grant expands limits and feature flags
  insert into public.arstar_extension_grants (workspace_id, extension_key, units, starts_at, expires_at)
  values
    (v_ws_a, 'socialAccounts', 2, now() - interval '1 hour', now() + interval '30 days'),
    (v_ws_a, 'crm', 1, now() - interval '1 hour', now() + interval '30 days'),
    (v_ws_a, 'aiActions', 10, now() - interval '2 days', now() - interval '1 day'); -- expired

  v_limit := public.arstar_plan_limit(v_ws_a, 'accounts');
  assert v_limit = 6, format('Expected 4 + 2 = 6 accounts, got %s', v_limit);
  assert public.arstar_entitlement(v_ws_a, 'crm') = true, 'Active crm extension grant should enable crm entitlement';
  assert public.arstar_plan_limit(v_ws_a, 'ai_actions') = 50, 'Expired aiActions grant must not add capacity';

  -- 4. arstar_consume enforces limit
  v_used := public.arstar_consume(v_ws_a, 'ai_actions', 50);
  assert v_used = 50, format('Expected used=50, got %s', v_used);
  begin
    perform public.arstar_consume(v_ws_a, 'ai_actions', 1);
    raise exception 'Expected P0001 quota rejection did not happen';
  exception when sqlstate 'P0001' then
    v_blocked := true;
  end;
  assert v_blocked, 'arstar_consume should block overflow';

  -- 5. Public page view counter respects is_public flag
  insert into public.arstar_link_pages (brand_id, workspace_id, slug, title, is_public)
  values
    (v_brand_a, v_ws_a, 'pub-' || left(v_brand_a::text, 8), 'Public Link', true),
    (v_brand_b, v_ws_b, 'priv-' || left(v_brand_b::text, 8), 'Private Link', false);

  perform public.arstar_increment_public_page_view('link', 'pub-' || left(v_brand_a::text, 8));
  perform public.arstar_increment_public_page_view('link', 'priv-' || left(v_brand_b::text, 8));

  select views into v_views from public.arstar_link_pages where slug = 'pub-' || left(v_brand_a::text, 8);
  assert v_views = 1, format('Public link page view expected 1, got %s', v_views);
  select views into v_views from public.arstar_link_pages where slug = 'priv-' || left(v_brand_b::text, 8);
  assert v_views = 0, format('Private link page view expected 0, got %s', v_views);

  -- 6. WhatsApp -> CRM lead atomic conversion & dedupe
  insert into public.brandmind_whatsapp_connections (id, brand_id, waba_id, phone_number_id, display_phone_number, status, verified_at)
  values (v_conn_a, v_brand_a, 'waba_' || left(v_conn_a::text, 8), 'pn_' || left(v_conn_a::text, 8), '+256700000001', 'connected', now());

  insert into public.brandmind_whatsapp_conversations (id, connection_id, brand_id, customer_wa_id, customer_display_name, state)
  values (v_conv_a, v_conn_a, v_brand_a, '256700123456', 'Amina K', 'open');

  v_lead_1 := public.arstar_convert_whatsapp_to_lead(v_brand_a, v_conv_a, v_user_a, null, 'Asked about launch package');
  v_lead_2 := public.arstar_convert_whatsapp_to_lead(v_brand_a, v_conv_a, v_user_a, 'Ignored duplicate', null);
  assert v_lead_1 is not null and v_lead_1 = v_lead_2, 'WhatsApp conversion must be idempotent per conversation';

  -- 7. Idea -> Draft atomic linkage
  insert into public.arstar_ideas (id, brand_id, workspace_id, title, body, source, status, created_by)
  values (v_idea_a, v_brand_a, v_ws_a, 'Launch thread', 'Share founder story', 'manual', 'open', v_user_a);

  insert into public.content_items (id, brand_id, title, caption, status, created_by)
  values (v_content_a, v_brand_a, 'Launch thread', 'Share founder story', 'draft', v_user_a);

  assert public.arstar_promote_idea_to_draft(v_brand_a, v_idea_a, v_content_a) = true, 'Idea promotion should succeed';
  assert exists (
    select 1 from public.arstar_ideas
    where id = v_idea_a and status = 'used' and used_content_id = v_content_a
  ), 'Idea should be marked used with content_id';
end $$;

rollback;
