-- Complete rollback procedure for:
--   supabase/migrations/20261129120000_fix_needs_review_recovery_and_privilege_hardening.sql
--
-- Restores the database schema, functions, and triggers to the exact state
-- immediately following 20261129093829_arstar_canva_persistent_connections.sql.
-- Safe to run inside an explicit transaction (BEGIN; ... COMMIT;).
-- After executing, remove the migration record ONLY when rolling back in a
-- controlled target environment:
--   delete from supabase_migrations.schema_migrations where version = '20261129120000';

begin;

-- 1. Drop defense-in-depth history/delete triggers added in 20261129120000
drop trigger if exists brandmind_guard_content_targets_delete on public.content_targets;
drop trigger if exists brandmind_guard_content_targets_insert on public.content_targets;
drop trigger if exists brandmind_guard_content_items_delete on public.content_items;
drop trigger if exists brandmind_guard_content_items_history on public.content_items;

drop function if exists public.brandmind_guard_content_targets_delete();
drop function if exists public.brandmind_guard_content_targets_insert();
drop function if exists public.brandmind_guard_content_items_delete();
drop function if exists public.brandmind_guard_content_items_history();

-- 2. Restore prior claim_immediate_publishing_targets (20261103085000) before dropping prepare_*
create or replace function public.claim_immediate_publishing_targets(
  p_content_id uuid,
  p_social_account_ids uuid[]
)
returns table(id uuid, content_id uuid, social_account_id uuid, attempt_count integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_brand_id uuid;
  v_status text;
  v_count integer;
begin
  if p_content_id is null or coalesce(pg_catalog.array_length(p_social_account_ids, 1),0)=0 then
    raise exception 'Content and at least one publishing destination are required.' using errcode='22023';
  end if;
  select c.brand_id,c.status into v_brand_id,v_status
  from public.content_items c where c.id=p_content_id for update;
  if not found then
    raise exception 'Content not found.' using errcode='22023';
  end if;
  if v_status in ('published','partial','failed','archived') then
    raise exception 'This content has prior publishing history. Duplicate it or use the specific failed-target recovery action.' using errcode='23505';
  end if;
  if exists (select 1 from public.content_targets t where t.content_id=p_content_id) then
    raise exception 'This content already has a publishing destination. Check its results before creating another attempt.' using errcode='23505';
  end if;
  select count(distinct a.id) into v_count
  from public.social_accounts a
  where a.id=any(p_social_account_ids)
    and a.brand_id=v_brand_id
    and a.status='connected'
    and coalesce(a.metadata->>'brandmindArchived','false') <> 'true';
  if v_count <> pg_catalog.array_length(p_social_account_ids,1) then
    raise exception 'One or more publishing accounts are not connected to the content brand.' using errcode='22023';
  end if;

  return query
  insert into public.content_targets as t
    (content_id,social_account_id,status,attempt_count,scheduled_at)
  select p_content_id, account_id, 'publishing', 1, null::timestamptz
  from pg_catalog.unnest(p_social_account_ids) as account_id
  returning t.id,t.content_id,t.social_account_id,t.attempt_count;
end;
$$;

revoke all on function public.claim_immediate_publishing_targets(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.claim_immediate_publishing_targets(uuid,uuid[]) to service_role;

-- 3. Drop new atomic content/recovery RPCs introduced in 20261129120000
drop function if exists public.prepare_immediate_publishing_targets(uuid, uuid[], jsonb);
drop function if exists public.update_editable_content_item(uuid, uuid, uuid, jsonb);
drop function if exists public.delete_safe_content_item(uuid, uuid);
drop function if exists public.reset_content_draft_if_no_targets(uuid);

-- 4. Restore prior reconcile_content_publishing_state (20261103073000)
create or replace function public.reconcile_content_publishing_state(p_content_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_current text;
  v_total bigint;
  v_pending bigint;
  v_published bigint;
  v_failed bigint;
  v_next_at timestamptz;
  v_first_published_at timestamptz;
  v_state text;
begin
  select status into v_current from public.content_items
    where id = p_content_id for update;
  if not found then return null; end if;

  select count(*),
         count(*) filter (where status in ('queued','publishing')),
         count(*) filter (where status='published'),
         count(*) filter (where status='failed'),
         min(scheduled_at) filter (where status='queued'),
         min(published_at) filter (where status='published')
  into v_total, v_pending, v_published, v_failed, v_next_at, v_first_published_at
  from public.content_targets where content_id=p_content_id;

  if v_total=0 then return v_current; end if;
  if v_pending>0 then v_state := 'scheduled';
  elsif v_published>0 and v_failed>0 then v_state := 'partial';
  elsif v_failed>0 then v_state := 'failed';
  elsif v_published>0 then v_state := 'published';
  else v_state := 'draft'; end if;

  update public.content_items set
    status = v_state,
    scheduled_at = case when v_pending>0 then v_next_at else null end,
    published_at = case when v_published>0 then v_first_published_at else null end
  where id=p_content_id;
  return v_state;
end;
$$;

revoke all on function public.reconcile_content_publishing_state(uuid) from public, anon, authenticated;
grant execute on function public.reconcile_content_publishing_state(uuid) to service_role;

-- 5. Restore prior resolve_uncertain_publishing_target (20261103092000)
create or replace function public.resolve_uncertain_publishing_target(
 p_target_id uuid,
 p_actor_id uuid,
 p_resolution text,
 p_evidence_url text,
 p_explanation text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
 v_content_id uuid;
 v_brand_id uuid;
 v_workspace_id uuid;
 v_account_brand_id uuid;
 v_platform text;
 v_status text;
 v_updated_at timestamptz;
 v_host text;
 v_new_parent text;
begin
 if p_target_id is null or p_actor_id is null
    or p_resolution not in ('published','failed') then
   raise exception 'Invalid resolution request.' using errcode='22023';
 end if;
 if length(trim(coalesce(p_explanation,''))) < 16
    or length(coalesce(p_explanation,'')) > 1500 then
   raise exception 'Explain what you checked (16 to 1500 characters).' using errcode='22023';
 end if;

 select t.content_id into v_content_id
 from public.content_targets t where t.id=p_target_id;
 if v_content_id is null then raise exception 'Target not found.' using errcode='22023'; end if;

 select ci.brand_id,b.workspace_id into v_brand_id,v_workspace_id
 from public.content_items ci
 join public.brands b on b.id=ci.brand_id
 where ci.id=v_content_id for update of ci;
 if not found then raise exception 'Content not found.' using errcode='22023'; end if;

 if not exists (
   select 1 from public.workspace_members wm
   where wm.workspace_id=v_workspace_id and wm.user_id=p_actor_id
     and wm.role in ('owner','admin')
 ) then
   raise exception 'Only workspace owners and admins may resolve uncertain posts.' using errcode='42501';
 end if;

 select t.status,t.updated_at,a.brand_id,a.platform
 into v_status,v_updated_at,v_account_brand_id,v_platform
 from public.content_targets t
 join public.social_accounts a on a.id=t.social_account_id
 where t.id=p_target_id and t.content_id=v_content_id for update of t;
 if not found or v_account_brand_id<>v_brand_id then
   raise exception 'Target or account does not belong to this content brand.' using errcode='42501';
 end if;
 if v_status<>'publishing' or v_updated_at > now()-interval '10 minutes' then
   raise exception 'Only publishing attempts older than 10 minutes can be resolved.' using errcode='23514';
 end if;

 if p_resolution='published' then
   if length(coalesce(p_evidence_url,''))>2048
      or coalesce(p_evidence_url,'') !~ '^https://[^/?#]+/[^[:space:]]+'
      or position('@' in coalesce(p_evidence_url,''))>0 then
      raise exception 'A direct HTTPS social-post link is required for a confirmed publication.' using errcode='22023';
   end if;
   v_host:=lower(split_part(split_part(p_evidence_url,'/',3),':',1));
   if not (
     (v_platform='facebook' and v_host in ('facebook.com','www.facebook.com','m.facebook.com'))
     or (v_platform='instagram' and v_host in ('instagram.com','www.instagram.com'))
     or (v_platform='linkedin' and v_host in ('linkedin.com','www.linkedin.com'))
     or (v_platform='x' and v_host in ('x.com','www.x.com','twitter.com','www.twitter.com'))
     or (v_platform='bluesky' and v_host='bsky.app')
   ) then
     raise exception 'Post URL must belong to the selected social provider.' using errcode='22023';
   end if;
   update public.content_targets set status='published',
     published_at=now(),last_error=null,updated_at=now()
   where id=p_target_id;
   update public.publishing_attempts set status='succeeded',
     provider_response=coalesce(provider_response,'{}'::jsonb) ||
       pg_catalog.jsonb_build_object('manualVerification',true,'evidenceUrl',p_evidence_url)
   where content_target_id=p_target_id and status='started';
 else
   if nullif(trim(coalesce(p_evidence_url,'')),'') is not null then
     raise exception 'Do not attach a publication link when confirming absence.' using errcode='22023';
   end if;
   update public.content_targets set status='failed',
      last_error='Manually verified absent from provider. Review before explicitly retrying.',
      updated_at=now()
   where id=p_target_id;
   update public.publishing_attempts set status='failed',
      error_message='Manually verified absent from provider; no automated retry.'
   where content_target_id=p_target_id and status='started';
 end if;
 insert into public.publishing_manual_resolutions
  (content_target_id,content_id,brand_id,resolved_by,resolution,evidence_url,explanation)
 values (p_target_id,v_content_id,v_brand_id,p_actor_id,p_resolution,
   case when p_resolution='published' then p_evidence_url else null end,trim(p_explanation));
 v_new_parent:=public.reconcile_content_publishing_state(v_content_id);
 return pg_catalog.jsonb_build_object('targetId',p_target_id,'contentId',v_content_id,
    'status',p_resolution,'aggregateStatus',v_new_parent,'manuallyVerified',true);
end;
$$;

revoke all on function public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text) to service_role;

commit;
