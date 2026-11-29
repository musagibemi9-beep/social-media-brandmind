-- Reconcile and manually resolve stale `needs_review` publishing targets,
-- expand allowed post evidence hosts for Threads/TikTok/YouTube/Pinterest,
-- and harden table privileges for browser roles across recently added tables.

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
  -- Serialise concurrent publishing workers on the parent row, and then
  -- re-read target states from a new READ COMMITTED statement snapshot.
  select status into v_current from public.content_items
    where id = p_content_id for update;
  if not found then return null; end if;

  select count(*),
         count(*) filter (where status in ('queued','publishing','needs_review')),
         count(*) filter (where status='published'),
         count(*) filter (where status='failed'),
         min(scheduled_at) filter (where status='queued'),
         min(published_at) filter (where status='published')
  into v_total, v_pending, v_published, v_failed, v_next_at, v_first_published_at
  from public.content_targets where content_id=p_content_id;

  -- No targets: leave the editable draft/approval state undisturbed.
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

revoke all on function public.reconcile_content_publishing_state(uuid)
  from public, anon, authenticated;
grant execute on function public.reconcile_content_publishing_state(uuid)
  to service_role;

comment on function public.reconcile_content_publishing_state(uuid)
is 'Service-role-only, parent-locked per-destination publishing status reconciliation (including needs_review pending targets); no external publishing side effects.';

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

 -- Always lock the parent BEFORE the target, matching reconciler lock order.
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

 -- `needs_review` targets have already crossed the staleness threshold via
 -- brandmind_flag_stale_publishing (which resets updated_at = now()), so they
 -- must be manually resolvable immediately without another 10-minute wait.
 if not (
   v_status = 'needs_review'
   or (v_status = 'publishing' and v_updated_at <= now() - interval '10 minutes')
 ) then
   raise exception 'Only uncertain attempts (needs_review or publishing older than 10 minutes) can be resolved.' using errcode='23514';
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
     or (v_platform='threads' and v_host in ('threads.net','www.threads.net','threads.com','www.threads.com'))
     or (v_platform='tiktok' and v_host in ('tiktok.com','www.tiktok.com'))
     or (v_platform='youtube' and v_host in ('youtube.com','www.youtube.com','m.youtube.com','youtu.be'))
     or (v_platform='pinterest' and v_host in ('pinterest.com','www.pinterest.com','pin.it'))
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

revoke all on function public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text)
  from public,anon,authenticated;
grant execute on function public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text)
  to service_role;

-- Revoke dangerous browser privileges on all public tables/views including
-- recently created tables regardless of whether postgres or supabase_admin owns them.
do $$
declare
  rec record;
begin
  for rec in
    select quote_ident(n.nspname) || '.' || quote_ident(c.relname) as fqname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v')
  loop
    begin
      execute format('revoke truncate, trigger, references on table %s from anon, authenticated', rec.fqname);
    exception when insufficient_privilege then
      raise notice 'Skipping revoke on % due to table ownership privilege limits.', rec.fqname;
    end;
  end loop;
end $$;

do $$
begin
  execute 'alter default privileges for role postgres in schema public revoke truncate, trigger, references on tables from anon, authenticated';
exception when insufficient_privilege then
  null;
end $$;

do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'supabase_admin') then
    execute 'alter default privileges for role supabase_admin in schema public revoke truncate, trigger, references on tables from anon, authenticated';
  end if;
exception when insufficient_privilege then
  null;
end $$;
