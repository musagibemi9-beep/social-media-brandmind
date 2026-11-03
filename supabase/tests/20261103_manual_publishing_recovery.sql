-- Transactional recovery regression: explicit human verification only.
-- No provider call is made; all inserted records are rolled back.
begin;
do $test$
declare
  v_brand uuid; v_user uuid; v_account uuid; v_platform text; v_other_user uuid;
  v_content uuid; v_target uuid; v_result jsonb; v_blocked bool; v_url text;
begin
 select b.id,wm.user_id,a.id,a.platform
 into v_brand,v_user,v_account,v_platform
 from public.brands b
 join public.workspace_members wm on wm.workspace_id=b.workspace_id and wm.role in ('owner','admin')
 join public.social_accounts a on a.brand_id=b.id
 where a.platform in ('facebook','instagram','linkedin','x','bluesky')
 limit 1;
 if v_user is null then raise exception 'Need one workspace owner with a social account for fixture.'; end if;
 select wm.user_id into v_other_user
 from public.workspace_members wm
 join public.brands b on b.workspace_id=wm.workspace_id
 where wm.user_id<>v_user and b.id<>v_brand limit 1;
 v_url:=case v_platform when 'facebook' then 'https://www.facebook.com/sample/posts/123'
   when 'instagram' then 'https://www.instagram.com/p/test123'
   when 'linkedin' then 'https://www.linkedin.com/feed/update/urn:li:activity:123'
   when 'x' then 'https://x.com/sample/status/123'
   else 'https://bsky.app/profile/sample/post/123' end;

 insert into public.content_items(brand_id,created_by,title,caption)
 values(v_brand,v_user,'Uncertain recovery test','This is never sent to providers')
 returning id into v_content;
 insert into public.content_targets(content_id,social_account_id,status,updated_at)
 values(v_content,v_account,'publishing',now()-interval '15 minutes')
 returning id into v_target;
 insert into public.publishing_attempts(content_target_id,status)
 values(v_target,'started');

 v_blocked:=false;
 begin
   perform public.resolve_uncertain_publishing_target(v_target,v_user,'published','https://example.com/post/123','Checked the post with the social platform.');
 exception when invalid_parameter_value then v_blocked:=true;
 end;
 if not v_blocked then raise exception 'Mismatched provider URL incorrectly accepted.'; end if;

 if v_other_user is not null then
   v_blocked:=false;
   begin
     perform public.resolve_uncertain_publishing_target(v_target,v_other_user,'published',v_url,'Checked the post with the social platform.');
   exception when insufficient_privilege then v_blocked:=true;
   end;
   if not v_blocked then raise exception 'Cross-workspace resolution incorrectly allowed.'; end if;
 end if;

 select public.resolve_uncertain_publishing_target(v_target,v_user,'published',v_url,'Found exact matching published post on the native platform.')
 into v_result;
 if v_result->>'status'<>'published' or v_result->>'aggregateStatus'<>'published' then
   raise exception 'Published resolution failed: %',v_result;
 end if;
 if not exists (select 1 from public.publishing_manual_resolutions where content_target_id=v_target and evidence_url=v_url)
 then raise exception 'Missing manual publication audit record.'; end if;
 v_blocked:=false;
 begin
   perform public.resolve_uncertain_publishing_target(v_target,v_user,'published',v_url,'Repeat verification after completed state.');
 exception when check_violation then v_blocked:=true;
 end;
 if not v_blocked then raise exception 'Repeat resolution was not blocked.'; end if;

 insert into public.content_items(brand_id,created_by,title,caption)
 values(v_brand,v_user,'Uncertain absence test','This is never sent to providers')
 returning id into v_content;
 insert into public.content_targets(content_id,social_account_id,status,updated_at)
 values(v_content,v_account,'publishing',now()-interval '15 minutes')
 returning id into v_target;
 select public.resolve_uncertain_publishing_target(v_target,v_user,'failed',null,'Checked provider history and verified no such post exists.')
 into v_result;
 if v_result->>'status'<>'failed' or v_result->>'aggregateStatus'<>'failed' then
   raise exception 'Absent-post resolution failed: %',v_result;
 end if;
 if exists (select 1 from public.publishing_manual_resolutions where content_target_id=v_target and evidence_url is not null)
 then raise exception 'Absent-post resolution should not carry a URL.'; end if;
 if has_function_privilege('authenticated','public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text)','EXECUTE')
    or has_function_privilege('anon','public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text)','EXECUTE') then
      raise exception 'Browser can call privileged resolution RPC.';
 end if;
end $test$;
rollback;
select 'PASS: publication link verification, owner access, cross-workspace block, audit, replay rejection, absent-post resolution; fixtures rolled back' as result;
