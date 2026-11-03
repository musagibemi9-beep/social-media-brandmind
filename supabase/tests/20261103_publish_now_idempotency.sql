-- Transactional regression: two destinations, replay, cross-brand rejection.
-- Uses existing authorized account IDs only as references; no live posts.
begin;
do $regression$
declare
  v_brand uuid;
  v_user uuid;
  v_a uuid;
  v_b uuid;
  v_other uuid;
  v_content uuid;
  v_key uuid := gen_random_uuid();
  v_rows integer;
  v_blocked boolean;
begin
  select brand_id,(array_agg(id order by id::text))[1],(array_agg(id order by id::text))[2]
  into v_brand,v_a,v_b
  from public.social_accounts
  where status='connected'
    and coalesce(metadata->>'brandmindArchived','false') <> 'true'
  group by brand_id having count(*)>=2 limit 1;
  select id into v_user from auth.users limit 1;
  if v_a is null or v_b is null or v_user is null then
    raise exception 'Fixture needs two connected accounts in one brand and one auth user.';
  end if;
  select id into v_other from public.social_accounts
  where brand_id<>v_brand and status='connected' limit 1;
  insert into public.content_items(brand_id,created_by,title,caption,publish_request_key)
  values(v_brand,v_user,'P1 idempotency fixture','No network publication.',v_key)
  returning id into v_content;

  v_blocked:=false;
  begin
    insert into public.content_items(brand_id,created_by,title,caption,publish_request_key)
    values(v_brand,v_user,'Duplicate request','No network publication.',v_key);
  exception when unique_violation then v_blocked:=true;
  end;
  if not v_blocked then raise exception 'Duplicate creation key was accepted.'; end if;

  select count(*) into v_rows from public.claim_immediate_publishing_targets(v_content,array[v_a,v_b]);
  if v_rows<>2 then raise exception 'Expected two reserved targets got %',v_rows; end if;

  v_blocked:=false;
  begin
    perform public.claim_immediate_publishing_targets(v_content,array[v_a,v_b]);
  exception when unique_violation then v_blocked:=true;
  end;
  if not v_blocked then raise exception 'Duplicate Publish Now was accepted.'; end if;

  select count(*) into v_rows from public.content_targets where content_id=v_content and status='publishing';
  if v_rows<>2 then raise exception 'Replay modified the target set.'; end if;

  if v_other is not null then
    insert into public.content_items(brand_id,created_by,title,caption)
    values(v_brand,v_user,'Cross-brand account fixture','No network publication.')
    returning id into v_content;
    v_blocked:=false;
    begin
      perform public.claim_immediate_publishing_targets(v_content,array[v_other]);
    exception when invalid_parameter_value then v_blocked:=true;
    end;
    if not v_blocked then raise exception 'Cross-brand dispatch was accepted.'; end if;
  end if;

  if has_function_privilege('authenticated','public.claim_immediate_publishing_targets(uuid,uuid[])','EXECUTE')
    or has_function_privilege('anon','public.claim_immediate_publishing_targets(uuid,uuid[])','EXECUTE') then
    raise exception 'Unsafe client grant on claim RPC.';
  end if;
end $regression$;
rollback;
select 'PASS: idempotent content key, one-shot destination claim, replay blocked, brand guard, client grants denied; fixtures rolled back' as result;
