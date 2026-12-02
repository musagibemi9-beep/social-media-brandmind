-- Reconcile and manually resolve stale `needs_review` publishing targets,
-- align SQL/TS provider evidence URL validation across all 9 platforms (including `/@handle` URLs),
-- atomically enforce publishing history locks and claim/delete guards in Postgres,
-- and harden browser-role table/view privileges across public objects.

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
 v_evidence_url text;
 v_host text;
 v_new_parent text;
begin
 if p_target_id is null or p_actor_id is null
    or p_resolution not in ('published','failed') then
   raise exception 'Invalid resolution request.' using errcode='22023';
 end if;
 if length(trim(coalesce(p_explanation,''))) < 16
    or length(trim(coalesce(p_explanation,''))) > 1500 then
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

 v_evidence_url := trim(coalesce(p_evidence_url, ''));
 if p_resolution='published' then
   -- Reject credentials (`@`), custom ports (`:`), whitespace, or non-post root paths
   -- in the authority segment while allowing `/@handle/...` paths for TikTok/Threads/YouTube.
   if length(v_evidence_url) = 0
      or length(v_evidence_url) > 2048
      or v_evidence_url !~* '^https://[^/?#@:[:space:]]+/[^?#/[:space:]][^[:space:]]*$' then
      raise exception 'A direct HTTPS social-post link is required for a confirmed publication.' using errcode='22023';
   end if;
   v_host := regexp_replace(lower(split_part(split_part(v_evidence_url,'/',3),':',1)), '\.$', '');
   if not (
     (v_platform='facebook' and (v_host in ('facebook.com','fb.watch') or v_host like '%.facebook.com'))
     or (v_platform='instagram' and (v_host='instagram.com' or v_host like '%.instagram.com'))
     or (v_platform='linkedin' and (v_host='linkedin.com' or v_host like '%.linkedin.com'))
     or (v_platform='x' and (v_host in ('x.com','twitter.com') or v_host like '%.x.com' or v_host like '%.twitter.com'))
     or (v_platform='bluesky' and (v_host='bsky.app' or v_host like '%.bsky.app'))
     or (v_platform='threads' and (v_host in ('threads.net','threads.com') or v_host like '%.threads.net' or v_host like '%.threads.com'))
     or (v_platform='tiktok' and (v_host='tiktok.com' or v_host like '%.tiktok.com'))
     or (v_platform='youtube' and (v_host in ('youtube.com','youtu.be') or v_host like '%.youtube.com'))
     or (v_platform='pinterest' and (v_host in ('pinterest.com','pin.it') or v_host like '%.pinterest.com'))
   ) then
     raise exception 'Post URL must belong to the selected social provider.' using errcode='22023';
   end if;
   update public.content_targets set status='published',
     published_at=now(),last_error=null,updated_at=now()
   where id=p_target_id;
   update public.publishing_attempts set status='succeeded',
     provider_response=coalesce(provider_response,'{}'::jsonb) ||
       pg_catalog.jsonb_build_object('manualVerification',true,'evidenceUrl',v_evidence_url)
   where content_target_id=p_target_id and status='started';
 else
   if length(v_evidence_url) > 0 then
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
   case when p_resolution='published' then v_evidence_url else null end,trim(p_explanation));
 v_new_parent:=public.reconcile_content_publishing_state(v_content_id);
 return pg_catalog.jsonb_build_object('targetId',p_target_id,'contentId',v_content_id,
    'status',p_resolution,'aggregateStatus',v_new_parent,'manuallyVerified',true);
end;
$$;

revoke all on function public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text)
  from public,anon,authenticated;
grant execute on function public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text)
  to service_role;

-- Harden immediate Publish Now claims against `publishing` and `needs_review` states
-- and provide a single atomic prepare+claim variant when updating an existing draft.
create or replace function public.prepare_immediate_publishing_targets(
  p_content_id uuid,
  p_social_account_ids uuid[],
  p_content_fields jsonb default null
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
  if v_status in ('published','partial','failed','archived','publishing','needs_review') then
    raise exception 'This content has prior or active publishing history. Duplicate it or use the specific recovery action.' using errcode='23505';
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

  if p_content_fields is not null then
    if pg_catalog.jsonb_typeof(p_content_fields) <> 'object' then
      raise exception 'Invalid content payload.' using errcode='22023';
    end if;
    update public.content_items c set
      title = case when p_content_fields ? 'title' then coalesce(nullif(trim(p_content_fields->>'title'), ''), c.title) else c.title end,
      caption = case when p_content_fields ? 'caption' then coalesce(p_content_fields->>'caption', '') else c.caption end,
      hashtags = case when p_content_fields ? 'hashtags' then coalesce(p_content_fields->'hashtags', '[]'::jsonb) else c.hashtags end,
      platform = case when p_content_fields ? 'platform' then coalesce(nullif(trim(p_content_fields->>'platform'), ''), c.platform) else c.platform end,
      format = case when p_content_fields ? 'format' then coalesce(nullif(trim(p_content_fields->>'format'), ''), c.format) else c.format end,
      objective = case when p_content_fields ? 'objective' then p_content_fields->>'objective' else c.objective end,
      source_content = case when p_content_fields ? 'source_content' then p_content_fields->>'source_content' else c.source_content end,
      source_url = case when p_content_fields ? 'source_url' then p_content_fields->>'source_url' else c.source_url end,
      ai_rationale = case when p_content_fields ? 'ai_rationale' then p_content_fields->>'ai_rationale' else c.ai_rationale end,
      media_urls = case when p_content_fields ? 'media_urls' then coalesce(p_content_fields->'media_urls', '[]'::jsonb) else c.media_urls end,
      status = 'draft',
      scheduled_at = null,
      published_at = null
    where c.id = p_content_id;
  end if;

  return query
  insert into public.content_targets as t
    (content_id,social_account_id,status,attempt_count,scheduled_at)
  select p_content_id, account_id, 'publishing', 1, null::timestamptz
  from pg_catalog.unnest(p_social_account_ids) as account_id
  returning t.id,t.content_id,t.social_account_id,t.attempt_count;
end;
$$;

revoke all on function public.prepare_immediate_publishing_targets(uuid,uuid[],jsonb) from public,anon,authenticated;
grant execute on function public.prepare_immediate_publishing_targets(uuid,uuid[],jsonb) to service_role;

create or replace function public.claim_immediate_publishing_targets(
  p_content_id uuid,
  p_social_account_ids uuid[]
)
returns table(id uuid, content_id uuid, social_account_id uuid, attempt_count integer)
language sql
security invoker
set search_path = ''
as $$
  select id, content_id, social_account_id, attempt_count
  from public.prepare_immediate_publishing_targets(p_content_id, p_social_account_ids, null::jsonb);
$$;

revoke all on function public.claim_immediate_publishing_targets(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.claim_immediate_publishing_targets(uuid,uuid[]) to service_role;

comment on function public.claim_immediate_publishing_targets(uuid,uuid[])
is 'Service-only atomic one-shot Publish Now reservation. Locks parent and rejects existing target or active publishing history; no provider calls.';

-- Atomic content item update/delete RPCs (prevent TOCTOU races between checking targets and writing/deleting).
create or replace function public.update_editable_content_item(
  p_content_id uuid,
  p_actor_id uuid,
  p_expected_brand_id uuid default null,
  p_updates jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item public.content_items%rowtype;
  v_updated public.content_items%rowtype;
  v_status text;
begin
  if p_content_id is null or p_actor_id is null or p_updates is null
     or pg_catalog.jsonb_typeof(p_updates) <> 'object' then
    raise exception 'Invalid content update request.' using errcode = '22023';
  end if;

  if current_user = 'authenticated' and p_actor_id is distinct from auth.uid() then
    raise exception 'Actor mismatch.' using errcode = '42501';
  end if;

  if p_updates ? 'published_at' or p_updates ? 'provider_post_ids'
     or p_updates ? 'brand_id' or p_updates ? 'created_by'
     or p_updates ? 'publish_request_key' then
    raise exception 'IMMUTABLE_PUBLISHING_FIELDS: publishing metadata and ownership cannot be edited directly.' using errcode = '42501';
  end if;

  select * into v_item
  from public.content_items c
  where c.id = p_content_id
  for update;

  if not found then
    raise exception 'Content not found.' using errcode = 'P0002';
  end if;

  if not exists (
    select 1
    from public.brands b
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where b.id = v_item.brand_id and wm.user_id = p_actor_id
  ) then
    raise exception 'Not authorized to update this content.' using errcode = '42501';
  end if;

  if p_expected_brand_id is not null and v_item.brand_id <> p_expected_brand_id then
    raise exception 'CROSS_BRAND_MOVE: content cannot be moved between brands.' using errcode = '42501';
  end if;

  perform 1 from public.content_targets t where t.content_id = p_content_id for update;

  if v_item.status in ('published','partial','publishing','failed','needs_review')
     or exists (
       select 1 from public.content_targets t
       where t.content_id = p_content_id
         and (t.status <> 'queued' or coalesce(t.attempt_count, 0) > 0
              or t.provider_post_id is not null or t.published_at is not null)
     ) then
    raise exception 'CONTENT_HISTORY_LOCKED: published, active, or attempted posts cannot be modified.' using errcode = '23514';
  end if;

  if p_updates ? 'status' then
    v_status := p_updates->>'status';
    if v_status is null or v_status not in ('draft','approved','scheduled','archived') then
      raise exception 'Invalid editable content status.' using errcode = '22023';
    end if;
  end if;

  update public.content_items c set
    title = case when p_updates ? 'title' then coalesce(nullif(trim(p_updates->>'title'), ''), v_item.title) else v_item.title end,
    caption = case when p_updates ? 'caption' then coalesce(p_updates->>'caption', '') else v_item.caption end,
    hashtags = case when p_updates ? 'hashtags' then coalesce(p_updates->'hashtags', '[]'::jsonb) else v_item.hashtags end,
    platform = case when p_updates ? 'platform' then coalesce(nullif(trim(p_updates->>'platform'), ''), v_item.platform) else v_item.platform end,
    format = case when p_updates ? 'format' then coalesce(nullif(trim(p_updates->>'format'), ''), v_item.format) else v_item.format end,
    objective = case when p_updates ? 'objective' then p_updates->>'objective' else v_item.objective end,
    source_content = case when p_updates ? 'source_content' then p_updates->>'source_content' else v_item.source_content end,
    source_url = case when p_updates ? 'source_url' then p_updates->>'source_url' else v_item.source_url end,
    ai_rationale = case when p_updates ? 'ai_rationale' then p_updates->>'ai_rationale' else v_item.ai_rationale end,
    media_urls = case when p_updates ? 'media_urls' then coalesce(p_updates->'media_urls', '[]'::jsonb) else v_item.media_urls end,
    status = case when p_updates ? 'status' then v_status else v_item.status end,
    scheduled_at = case when p_updates ? 'scheduled_at' then nullif(p_updates->>'scheduled_at', '')::timestamptz else v_item.scheduled_at end
  where c.id = p_content_id
  returning * into v_updated;

  return pg_catalog.to_jsonb(v_updated);
end;
$$;

revoke all on function public.update_editable_content_item(uuid,uuid,uuid,jsonb) from public, anon;
grant execute on function public.update_editable_content_item(uuid,uuid,uuid,jsonb) to authenticated, service_role;

create or replace function public.delete_safe_content_item(
  p_content_id uuid,
  p_actor_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item public.content_items%rowtype;
begin
  if p_content_id is null or p_actor_id is null then
    raise exception 'Invalid content delete request.' using errcode = '22023';
  end if;

  if current_user = 'authenticated' and p_actor_id is distinct from auth.uid() then
    raise exception 'Actor mismatch.' using errcode = '42501';
  end if;

  select * into v_item
  from public.content_items c
  where c.id = p_content_id
  for update;

  if not found then
    raise exception 'Content not found.' using errcode = 'P0002';
  end if;

  if not exists (
    select 1
    from public.brands b
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where b.id = v_item.brand_id and wm.user_id = p_actor_id
  ) then
    raise exception 'Not authorized to delete this content.' using errcode = '42501';
  end if;

  perform 1 from public.content_targets t where t.content_id = p_content_id for update;

  if v_item.status in ('publishing','needs_review')
     or exists (
       select 1 from public.content_targets t
       where t.content_id = p_content_id
         and t.status in ('publishing','needs_review')
     ) then
    raise exception 'CONTENT_DELETE_BLOCKED: active or unverified publishing posts cannot be deleted until resolved.' using errcode = '23514';
  end if;

  delete from public.content_targets where content_id = p_content_id;
  delete from public.content_items where id = p_content_id;
  return true;
end;
$$;

revoke all on function public.delete_safe_content_item(uuid,uuid) from public, anon;
grant execute on function public.delete_safe_content_item(uuid,uuid) to authenticated, service_role;

create or replace function public.reset_content_draft_if_no_targets(p_content_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_count bigint;
begin
  select status into v_status from public.content_items where id = p_content_id for update;
  if not found then return null; end if;

  perform 1 from public.content_targets where content_id = p_content_id for update;
  select count(*) into v_count from public.content_targets where content_id = p_content_id;

  if v_count = 0 then
    if v_status = 'scheduled' then
      update public.content_items set status = 'draft', scheduled_at = null where id = p_content_id;
      return 'draft';
    end if;
    return v_status;
  end if;

  return public.reconcile_content_publishing_state(p_content_id);
end;
$$;

revoke all on function public.reset_content_draft_if_no_targets(uuid) from public, anon, authenticated;
grant execute on function public.reset_content_draft_if_no_targets(uuid) to service_role;

-- Defense-in-depth triggers preventing non-atomic bypasses on content_items and content_targets.
create or replace function public.brandmind_guard_content_targets_delete()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.status in ('publishing','needs_review') then
    raise exception 'CONTENT_DELETE_BLOCKED: active or unverified publishing targets cannot be deleted until resolved.' using errcode = '23514';
  end if;
  return old;
end;
$$;

drop trigger if exists brandmind_guard_content_targets_delete on public.content_targets;
create trigger brandmind_guard_content_targets_delete
  before delete on public.content_targets
  for each row execute function public.brandmind_guard_content_targets_delete();

create or replace function public.brandmind_guard_content_targets_insert()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cid uuid;
  v_parent_status text;
begin
  for v_cid in select distinct i.content_id from inserted i loop
    select c.status into v_parent_status
    from public.content_items c
    where c.id = v_cid
    for update;

    if v_parent_status in ('published','partial','publishing','failed','needs_review','archived') then
      raise exception 'CONTENT_HISTORY_LOCKED: cannot schedule or attach targets to historical or locked content.' using errcode = '23514';
    end if;

    if exists (
      select 1 from public.content_targets t
      where t.content_id = v_cid
        and not exists (select 1 from inserted i where i.id = t.id)
        and (t.status <> 'queued' or coalesce(t.attempt_count, 0) > 0
             or t.provider_post_id is not null or t.published_at is not null)
    ) then
      raise exception 'CONTENT_HISTORY_LOCKED: cannot attach targets to content with existing publishing attempts.' using errcode = '23514';
    end if;
  end loop;
  return null;
end;
$$;

drop trigger if exists brandmind_guard_content_targets_insert on public.content_targets;
create trigger brandmind_guard_content_targets_insert
  after insert on public.content_targets
  referencing new table as inserted
  for each statement execute function public.brandmind_guard_content_targets_insert();

create or replace function public.brandmind_guard_content_items_delete()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform 1 from public.content_targets t where t.content_id = old.id for update;
  if old.status in ('publishing','needs_review')
     or exists (
       select 1 from public.content_targets t
       where t.content_id = old.id
         and t.status in ('publishing','needs_review')
     ) then
    raise exception 'CONTENT_DELETE_BLOCKED: active or unverified publishing posts cannot be deleted until resolved.' using errcode = '23514';
  end if;
  return old;
end;
$$;

drop trigger if exists brandmind_guard_content_items_delete on public.content_items;
create trigger brandmind_guard_content_items_delete
  before delete on public.content_items
  for each row execute function public.brandmind_guard_content_items_delete();

create or replace function public.brandmind_guard_content_items_history()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_locked boolean;
begin
  perform 1 from public.content_targets t where t.content_id = old.id for update;
  v_locked := old.status in ('published','partial','publishing','failed','needs_review')
    or exists (
      select 1 from public.content_targets t
      where t.content_id = old.id
        and (t.status <> 'queued' or coalesce(t.attempt_count, 0) > 0
             or t.provider_post_id is not null or t.published_at is not null)
    );

  if v_locked then
    if new.brand_id is distinct from old.brand_id
       or new.created_by is distinct from old.created_by
       or new.title is distinct from old.title
       or new.caption is distinct from old.caption
       or new.hashtags is distinct from old.hashtags
       or new.platform is distinct from old.platform
       or new.format is distinct from old.format
       or new.objective is distinct from old.objective
       or new.source_content is distinct from old.source_content
       or new.source_url is distinct from old.source_url
       or new.ai_rationale is distinct from old.ai_rationale
       or new.media_urls is distinct from old.media_urls then
      raise exception 'CONTENT_HISTORY_LOCKED: published, active, or attempted posts cannot have their copy or identity edited.' using errcode = '23514';
    end if;

    if current_user in ('anon','authenticated')
       and (
         new.status is distinct from old.status
         or new.scheduled_at is distinct from old.scheduled_at
         or new.published_at is distinct from old.published_at
         or new.provider_post_ids is distinct from old.provider_post_ids
         or new.publish_request_key is distinct from old.publish_request_key
       ) then
      raise exception 'CONTENT_HISTORY_LOCKED: browser roles cannot mutate historical publishing state.' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists brandmind_guard_content_items_history on public.content_items;
create trigger brandmind_guard_content_items_history
  before update on public.content_items
  for each row execute function public.brandmind_guard_content_items_history();

-- Revoke dangerous browser privileges on all public tables/views/materialized views
-- and restrict unauthenticated `anon` write grants on internal ARSTAR tables.
do $$
declare
  rec record;
begin
  for rec in
    select quote_ident(n.nspname) || '.' || quote_ident(c.relname) as fqname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    begin
      execute format('revoke truncate, trigger, references on table %s from anon, authenticated', rec.fqname);
    exception when insufficient_privilege then
      raise notice 'Skipping revoke on % due to table ownership privilege limits.', rec.fqname;
    end;
  end loop;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'public.arstar_competitors',
    'public.arstar_competitor_snapshots',
    'public.arstar_ideas',
    'public.arstar_reseller_orgs',
    'public.arstar_usage_counters',
    'public.arstar_publishing_review_queue',
    'public.arstar_best_times'
  ] loop
    if to_regclass(t) is not null then
      begin
        execute format('revoke all on %s from anon', t);
      exception when insufficient_privilege then
        null;
      end;
    end if;
  end loop;

  foreach t in array array[
    'public.arstar_plans',
    'public.arstar_provider_capabilities',
    'public.arstar_brand_kit_pages',
    'public.arstar_link_pages'
  ] loop
    if to_regclass(t) is not null then
      begin
        execute format('revoke insert, update, delete on %s from anon', t);
      exception when insufficient_privilege then
        null;
      end;
    end if;
  end loop;

  foreach t in array array[
    'public.arstar_plans',
    'public.arstar_provider_capabilities'
  ] loop
    if to_regclass(t) is not null then
      begin
        execute format('revoke insert, update, delete on %s from authenticated', t);
      exception when insufficient_privilege then
        null;
      end;
    end if;
  end loop;
end $$;

-- Ensure future tables owned by postgres (and supabase_admin when executed with sufficient
-- privileges; note supabase_admin default ACL adjustments require supabase_admin ownership)
-- never inherit TRUNCATE, TRIGGER, or REFERENCES for anon/authenticated.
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
