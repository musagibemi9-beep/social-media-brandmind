-- Transactional P1 regression: status is derived from targets, not first success.
-- Fixtures stay uncommitted and are rolled back; no provider request is made.
begin;
do $p1$
declare
 v_brand uuid;
 v_actor uuid;
 v_account_a uuid;
 v_account_b uuid;
 v_content uuid;
 v_target_a uuid;
 v_target_b uuid;
 v_state text;
begin
 select brand_id, (array_agg(id order by id::text))[1], (array_agg(id order by id::text))[2]
 into v_brand, v_account_a, v_account_b
 from public.social_accounts
 group by brand_id
 having count(*) >= 2
 limit 1;
 if v_brand is null or v_account_a=v_account_b then
    raise exception 'Need one test brand with two social account rows.';
 end if;
 select id into v_actor from auth.users limit 1;
 if v_actor is null then raise exception 'Need one auth user to run this regression.'; end if;

 insert into public.content_items(brand_id,created_by,title,caption)
 values(v_brand,v_actor,'P1 transactional state fixture','No social posts are sent.')
 returning id into v_content;
 insert into public.content_targets(content_id,social_account_id,status,scheduled_at)
 values(v_content,v_account_a,'queued','2099-01-01 00:00:00+00') returning id into v_target_a;
 insert into public.content_targets(content_id,social_account_id,status,scheduled_at)
 values(v_content,v_account_b,'queued','2099-01-01 01:00:00+00') returning id into v_target_b;
 select public.reconcile_content_publishing_state(v_content) into v_state;
 if v_state <> 'scheduled' then raise exception 'Expected scheduled, got %',v_state; end if;

 update public.content_targets set status='published',published_at=now()
 where id=v_target_a;
 select public.reconcile_content_publishing_state(v_content) into v_state;
 if v_state <> 'scheduled' then raise exception 'Early success misreported: %',v_state; end if;

 update public.content_targets set status='failed' where id=v_target_b;
 select public.reconcile_content_publishing_state(v_content) into v_state;
 if v_state <> 'partial' then raise exception 'Expected partial, got %',v_state; end if;

 update public.content_targets set status='published',published_at=now() where id=v_target_b;
 select public.reconcile_content_publishing_state(v_content) into v_state;
 if v_state <> 'published' then raise exception 'Expected full published, got %',v_state; end if;

 update public.content_targets set status='failed',published_at=null where id in(v_target_a,v_target_b);
 select public.reconcile_content_publishing_state(v_content) into v_state;
 if v_state <> 'failed' then raise exception 'Expected all failed, got %',v_state; end if;

 update public.content_targets set status='canceled' where id in(v_target_a,v_target_b);
 select public.reconcile_content_publishing_state(v_content) into v_state;
 if v_state <> 'draft' then raise exception 'Expected canceled/draft, got %',v_state; end if;
end $p1$;
rollback;
select 'PASS: scheduled, partial, published, failed and canceled content states; fixtures rolled back' as result;
