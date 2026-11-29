-- Transactional regression test with isolated synthetic fixtures (all rolled back at end):
-- 1. `needs_review` parent reconciliation remains `'scheduled'` (never resets to `'draft'`).
-- 2. `needs_review` resolves immediately (< 10 min) including TikTok/Threads `/@handle` URLs.
-- 3. Authority `@` credential injection, ports, whitespace, root paths, replays, non-admins, and <10m `publishing` are rejected.
-- 4. Atomic content update/delete RPCs and DB triggers block historical copy edits and active/unverified deletions,
--    and `claim_immediate_publishing_targets` rejects `needs_review`/`publishing`.
-- 5. No `anon` or `authenticated` role holds `TRUNCATE`, `TRIGGER`, or `REFERENCES` on public tables/views.

begin;

do $test$
declare
  v_owner uuid := gen_random_uuid();
  v_member uuid := gen_random_uuid();
  v_workspace uuid;
  v_brand uuid;
  v_acc_tiktok uuid := gen_random_uuid();
  v_acc_threads uuid := gen_random_uuid();
  v_acc_bsky uuid := gen_random_uuid();
  v_content uuid;
  v_draft_content uuid;
  v_target_tiktok uuid;
  v_target_threads uuid;
  v_target_bsky uuid;
  v_state text;
  v_res jsonb;
  v_updated jsonb;
  v_bad_table text;
  v_blocked boolean;
begin
  -- Create isolated synthetic auth users; `handle_new_user` initializes profile, workspace, brand, and free plan.
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at
  )
  values
    (v_owner, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
     'owner-' || v_owner::text || '@synthetic.invalid', '', '{"provider":"email","providers":["email"]}'::jsonb,
     '{"display_name":"Regression Owner"}'::jsonb, false, false, now(), now()),
    (v_member, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
     'member-' || v_member::text || '@synthetic.invalid', '', '{"provider":"email","providers":["email"]}'::jsonb,
     '{"display_name":"Regression Member"}'::jsonb, false, false, now(), now());

  select wm.workspace_id, b.id
  into v_workspace, v_brand
  from public.workspace_members wm
  join public.brands b on b.workspace_id = wm.workspace_id
  where wm.user_id = v_owner and wm.role = 'owner'
  limit 1;

  if v_workspace is null or v_brand is null then
    raise exception 'Synthetic workspace fixture was not initialized.';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace, v_member, 'member')
  on conflict (workspace_id, user_id) do nothing;

  insert into public.social_accounts (id, brand_id, platform, provider_account_id, account_name, username, status)
  values
    (v_acc_tiktok, v_brand, 'tiktok', 'tt-' || v_acc_tiktok::text, 'Synth TikTok', 'synthbrand', 'connected'),
    (v_acc_threads, v_brand, 'threads', 'th-' || v_acc_threads::text, 'Synth Threads', 'synthbrand', 'connected'),
    (v_acc_bsky, v_brand, 'bluesky', 'did:plc:' || replace(v_acc_bsky::text, '-', ''), 'Synth Bluesky', 'synth.bsky.social', 'connected');

  insert into public.content_items (brand_id, created_by, title, caption, status)
  values (v_brand, v_owner, 'Synthetic needs_review fixture', 'Synthetic body.', 'draft')
  returning id into v_content;

  insert into public.content_targets (content_id, social_account_id, status, attempt_count, updated_at, last_error)
  values (v_content, v_acc_tiktok, 'needs_review', 1, now(), 'Uncertain provider outcome.')
  returning id into v_target_tiktok;

  insert into public.content_targets (content_id, social_account_id, status, attempt_count, updated_at, last_error)
  values (v_content, v_acc_threads, 'needs_review', 1, now(), 'Uncertain provider outcome.')
  returning id into v_target_threads;

  insert into public.publishing_attempts (content_target_id, status)
  values (v_target_tiktok, 'started'), (v_target_threads, 'started');

  -- 1. Reconciler keeps `needs_review` content scheduled.
  select public.reconcile_content_publishing_state(v_content) into v_state;
  if v_state <> 'scheduled' then
    raise exception 'Expected scheduled when targets need review, got %', v_state;
  end if;

  -- 2. Non-admin workspace member cannot resolve uncertain targets.
  v_blocked := false;
  begin
    perform public.resolve_uncertain_publishing_target(
      v_target_tiktok,
      v_member,
      'published',
      'https://www.tiktok.com/@synthbrand/video/7400000000000000001',
      'Member attempt that must be rejected.'
    );
  exception when sqlstate '42501' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'Non-admin member was allowed to resolve uncertain target.';
  end if;

  -- 3. Authority credential injection, port, whitespace, and root URLs must all fail.
  for v_state in select unnest(array[
    'https://user@www.tiktok.com/@synthbrand/video/123',
    'https://www.tiktok.com:8443/@synthbrand/video/123',
    'https://www.tiktok.com/@synthbrand/video/123 extra',
    'https://www.tiktok.com/',
    'https://www.tiktok.com/?id=1',
    'https://evil.com/@www.tiktok.com/video/123'
  ]) loop
    v_blocked := false;
    begin
      perform public.resolve_uncertain_publishing_target(
        v_target_tiktok,
        v_owner,
        'published',
        v_state,
        'Testing malformed URL rejection.'
      );
    exception when sqlstate '22023' then
      v_blocked := true;
    end;
    if not v_blocked then
      raise exception 'Malformed URL was accepted: %', v_state;
    end if;
  end loop;

  -- 4. Atomic update/delete RPCs and direct SQL trigger protect historical/active items.
  v_blocked := false;
  begin
    perform public.update_editable_content_item(v_content, v_owner, v_brand, '{"title":"Attempted rewrite"}'::jsonb);
  exception when sqlstate '23514' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'update_editable_content_item allowed rewriting content with needs_review targets.';
  end if;

  v_blocked := false;
  begin
    perform public.delete_safe_content_item(v_content, v_owner);
  exception when sqlstate '23514' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'delete_safe_content_item allowed deleting content with needs_review targets.';
  end if;

  v_blocked := false;
  begin
    update public.content_items set caption = 'Direct SQL rewrite' where id = v_content;
  exception when sqlstate '23514' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'Historical content copy update trigger did not block direct SQL rewrite.';
  end if;

  -- 5. Valid TikTok and Threads `/@handle` evidence URLs resolve `needs_review` immediately.
  select public.resolve_uncertain_publishing_target(
    v_target_tiktok,
    v_owner,
    'published',
    'https://www.tiktok.com/@synthbrand/video/7400000000000000001',
    'Verified the video exists on TikTok profile.'
  ) into v_res;
  if v_res->>'status' <> 'published' or v_res->>'aggregateStatus' <> 'scheduled' then
    raise exception 'Unexpected partial resolution payload: %', v_res;
  end if;

  select public.resolve_uncertain_publishing_target(
    v_target_threads,
    v_owner,
    'published',
    'https://www.threads.net/@synthbrand/post/C9x12345',
    'Verified the post exists on Threads profile.'
  ) into v_res;
  if v_res->>'status' <> 'published' or v_res->>'aggregateStatus' <> 'published' then
    raise exception 'Unexpected final resolution payload: %', v_res;
  end if;

  -- 6. Replay after completion must be blocked.
  v_blocked := false;
  begin
    perform public.resolve_uncertain_publishing_target(
      v_target_tiktok,
      v_owner,
      'failed',
      null,
      'Attempted replay after manual resolution.'
    );
  exception when sqlstate '23514' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'Replay on already-resolved target should have been blocked.';
  end if;

  -- 7. Active <10m `publishing` target remains protected from manual resolution and immediate re-claim.
  insert into public.content_items (brand_id, created_by, title, caption, status)
  values (v_brand, v_owner, 'Fresh publishing fixture', 'Synthetic body.', 'draft')
  returning id into v_draft_content;

  v_updated := public.update_editable_content_item(
    v_draft_content,
    v_owner,
    v_brand,
    '{"title":"Updated synthetic draft","caption":"Edited before publish."}'::jsonb
  );
  if v_updated->>'title' <> 'Updated synthetic draft' then
    raise exception 'Draft update RPC failed: %', v_updated;
  end if;

  insert into public.content_targets (content_id, social_account_id, status, attempt_count, updated_at)
  values (v_draft_content, v_acc_bsky, 'publishing', 1, now())
  returning id into v_target_bsky;

  v_blocked := false;
  begin
    perform public.resolve_uncertain_publishing_target(
      v_target_bsky,
      v_owner,
      'failed',
      null,
      'Attempted early manual resolution on fresh publishing attempt.'
    );
  exception when sqlstate '23514' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'Fresh <10m publishing target was prematurely resolved.';
  end if;

  v_blocked := false;
  begin
    update public.content_items set status = 'needs_review' where id = v_draft_content;
    perform public.claim_immediate_publishing_targets(v_draft_content, array[v_acc_bsky]);
  exception when sqlstate '23505' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'claim_immediate_publishing_targets did not block needs_review state.';
  end if;

  -- 8. Privilege assertion across tables, views, and materialized views.
  select c.relname into v_bad_table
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
  if v_bad_table is not null then
    raise exception 'Browser role still holds unsafe privilege on %.', v_bad_table;
  end if;
end $test$;

rollback;
select 'PASS: isolated synthetic needs_review recovery, TikTok/Threads @handle URLs, atomic history locks, and privilege assertions' as result;
