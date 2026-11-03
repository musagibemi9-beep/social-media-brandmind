-- P1: claim an entire Publish Now destination set once, atomically.
-- Never overwrite published, queued, in-flight, or failed targets on replay.
-- Ordinary users do not have EXECUTE; only the server's service_role may call.
alter table public.content_items
  add column if not exists publish_request_key uuid;

create unique index if not exists content_items_author_submit_key_uidx
on public.content_items (created_by,publish_request_key)
where publish_request_key is not null;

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

comment on function public.claim_immediate_publishing_targets(uuid,uuid[])
is 'Service-only atomic one-shot Publish Now reservation. Locks parent and rejects existing target history; no provider calls.';
