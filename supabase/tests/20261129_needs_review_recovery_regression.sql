-- Transactional regression: needs_review reconciliation & immediate manual recovery.
-- No provider call is made; all inserted records are rolled back.
begin;
do $test$
declare
  v_brand uuid; v_user uuid; v_account_a uuid; v_account_b uuid; v_platform text;
  v_content uuid; v_target_a uuid; v_target_b uuid;
  v_state text; v_result jsonb; v_blocked bool; v_url text;
begin
  select b.id, wm.user_id,
    (array_agg(a.id order by a.id::text))[1],
    (array_agg(a.id order by a.id::text))[2],
    (array_agg(a.platform order by a.id::text))[1]
  into v_brand, v_user, v_account_a, v_account_b, v_platform
  from public.brands b
  join public.workspace_members wm on wm.workspace_id = b.workspace_id and wm.role in ('owner','admin')
  join public.social_accounts a on a.brand_id = b.id
  where a.platform in ('facebook','instagram','linkedin','x','bluesky','threads','tiktok','youtube','pinterest')
  group by b.id, wm.user_id
  having count(*) >= 2
  limit 1;
  if v_user is null or v_account_a = v_account_b then
    raise exception 'Need one workspace owner with two social account rows for fixture.';
  end if;

  v_url := case v_platform
    when 'facebook' then 'https://www.facebook.com/sample/posts/123'
    when 'instagram' then 'https://www.instagram.com/p/test123'
    when 'linkedin' then 'https://www.linkedin.com/feed/update/urn:li:activity:123'
    when 'x' then 'https://x.com/sample/status/123'
    when 'threads' then 'https://www.threads.net/@sample/post/123'
    when 'tiktok' then 'https://www.tiktok.com/@sample/video/123'
    when 'youtube' then 'https://www.youtube.com/watch?v=123'
    when 'pinterest' then 'https://www.pinterest.com/pin/123/'
    else 'https://bsky.app/profile/sample/post/123'
  end;

  insert into public.content_items(brand_id, created_by, title, caption)
  values(v_brand, v_user, 'needs_review recovery fixture', 'Never sent to providers')
  returning id into v_content;

  -- Simulate brandmind_flag_stale_publishing setting status='needs_review' and updated_at=now().
  insert into public.content_targets(content_id, social_account_id, status, updated_at)
  values(v_content, v_account_a, 'needs_review', now())
  returning id into v_target_a;
  insert into public.content_targets(content_id, social_account_id, status, published_at, updated_at)
  values(v_content, v_account_b, 'published', now(), now())
  returning id into v_target_b;
  insert into public.publishing_attempts(content_target_id, status)
  values(v_target_a, 'started');

  -- Parent must stay scheduled while needs_review is unresolved (must NOT prematurely say published or draft).
  select public.reconcile_content_publishing_state(v_content) into v_state;
  if v_state <> 'scheduled' then
    raise exception 'Expected scheduled while needs_review target is pending, got %', v_state;
  end if;

  -- Fresh needs_review target (updated_at = now()) must resolve immediately.
  select public.resolve_uncertain_publishing_target(
    v_target_a,
    v_user,
    'published',
    v_url,
    'Verified on native platform after reconciler flagged needs_review.'
  ) into v_result;
  if v_result->>'status' <> 'published' or v_result->>'aggregateStatus' <> 'published' then
    raise exception 'Immediate needs_review resolution to published failed: %', v_result;
  end if;

  -- Replay after resolution must be rejected.
  v_blocked := false;
  begin
    perform public.resolve_uncertain_publishing_target(
      v_target_a,
      v_user,
      'published',
      v_url,
      'Repeat resolution check after target already resolved.'
    );
  exception when check_violation then v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'Repeat resolution of resolved target was not blocked.';
  end if;

  -- Second fixture: needs_review resolved as absent -> partial when sibling succeeded.
  insert into public.content_items(brand_id, created_by, title, caption)
  values(v_brand, v_user, 'needs_review absent fixture', 'Never sent to providers')
  returning id into v_content;
  insert into public.content_targets(content_id, social_account_id, status, updated_at)
  values(v_content, v_account_a, 'needs_review', now())
  returning id into v_target_a;
  insert into public.content_targets(content_id, social_account_id, status, published_at, updated_at)
  values(v_content, v_account_b, 'published', now(), now())
  returning id into v_target_b;

  select public.resolve_uncertain_publishing_target(
    v_target_a,
    v_user,
    'failed',
    null,
    'Checked native platform post feed and confirmed nothing went live.'
  ) into v_result;
  if v_result->>'status' <> 'failed' or v_result->>'aggregateStatus' <> 'partial' then
    raise exception 'Absent needs_review resolution failed: %', v_result;
  end if;

  -- Recent publishing (< 10 min) must still be rejected.
  insert into public.content_items(brand_id, created_by, title, caption)
  values(v_brand, v_user, 'fresh publishing guard fixture', 'Never sent to providers')
  returning id into v_content;
  insert into public.content_targets(content_id, social_account_id, status, updated_at)
  values(v_content, v_account_a, 'publishing', now())
  returning id into v_target_a;
  v_blocked := false;
  begin
    perform public.resolve_uncertain_publishing_target(
      v_target_a,
      v_user,
      'failed',
      null,
      'Should be blocked because fresh publishing has not crossed 10 min.'
    );
  exception when check_violation then v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'Fresh publishing target (< 10m) was unexpectedly resolvable.';
  end if;
end $test$;
rollback;
select 'PASS: needs_review reconciliation, immediate manual resolution, replay guard, and fresh publishing protection' as result;
