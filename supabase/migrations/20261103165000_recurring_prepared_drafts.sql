-- Prepare a single occurrence as an editable draft. This migration does NOT queue
-- or publish content, and it does not change existing content targets.
create table if not exists public.recurring_prepared_drafts (
  occurrence_id uuid primary key references public.recurring_draft_occurrences(id) on delete cascade,
  campaign_id uuid not null references public.recurring_campaigns(id) on delete cascade,
  content_id uuid not null unique references public.content_items(id) on delete cascade,
  prepared_by uuid not null references auth.users(id) on delete restrict,
  prepared_at timestamptz not null default now()
);
create index if not exists recurring_prepared_drafts_campaign_idx
  on public.recurring_prepared_drafts(campaign_id,prepared_at);
alter table public.recurring_prepared_drafts enable row level security;
revoke all on public.recurring_prepared_drafts from public,anon,authenticated;
grant select,insert on public.recurring_prepared_drafts to authenticated;

create policy recurring_prepared_drafts_select on public.recurring_prepared_drafts
  for select to authenticated using (
    exists (
      select 1 from public.recurring_campaigns r
      join public.brands b on b.id=r.brand_id
      join public.workspace_members wm on wm.workspace_id=b.workspace_id
      where r.id=recurring_prepared_drafts.campaign_id
        and wm.user_id=(select auth.uid())
    )
  );
create policy recurring_prepared_drafts_insert on public.recurring_prepared_drafts
  for insert to authenticated with check (
    prepared_by=(select auth.uid())
    and exists (
      select 1 from public.recurring_draft_occurrences o
      join public.recurring_campaigns r on r.id=o.campaign_id
      join public.brands b on b.id=r.brand_id
      join public.workspace_members wm on wm.workspace_id=b.workspace_id
      join public.content_items c on c.id=recurring_prepared_drafts.content_id
      where o.id=recurring_prepared_drafts.occurrence_id
        and o.campaign_id=recurring_prepared_drafts.campaign_id
        and o.status='draft'
        and r.status='active'
        and o.scheduled_at > now()
        and c.brand_id=r.brand_id
        and c.created_by=(select auth.uid())
        and c.status='draft'
        and wm.user_id=(select auth.uid())
    )
  );

-- Invoker privileges and RLS preserve the caller's workspace scope.
-- Unique occurrence_id prevents duplicate drafts even with concurrent requests.
create or replace function public.prepare_recurring_occurrence_draft(
  p_occurrence_id uuid
) returns uuid
language plpgsql security invoker set search_path=''
as $$
declare
  v_campaign public.recurring_campaigns%rowtype;
  v_occurrence public.recurring_draft_occurrences%rowtype;
  v_existing uuid;
  v_content_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;
  select content_id into v_existing
    from public.recurring_prepared_drafts
    where occurrence_id=p_occurrence_id;
  if v_existing is not null then
    return v_existing;
  end if;

  select * into v_occurrence from public.recurring_draft_occurrences
    where id=p_occurrence_id;
  if not found or v_occurrence.status<>'draft' then
    raise exception 'Recurrence date is not available';
  end if;
  if v_occurrence.scheduled_at<=now() then
    raise exception 'Recurrence date is in the past';
  end if;
  select * into v_campaign from public.recurring_campaigns
    where id=v_occurrence.campaign_id;
  if not found or v_campaign.status<>'active' then
    raise exception 'Activate this campaign before preparing a draft';
  end if;
  -- This operation is not a publishing approval. It only creates a draft.
  insert into public.content_items(
    brand_id,created_by,title,caption,platform,format,status,scheduled_at
  ) values (
    v_campaign.brand_id,(select auth.uid()),
    left(v_campaign.name||' · '||v_occurrence.local_date::text,240),
    v_campaign.template_caption,'multi-platform','social-post','draft',null
  ) returning id into v_content_id;

  -- A concurrent insertion causes a unique violation and rolls back the
  -- entire transaction, including the new draft; no orphan is created.
  insert into public.recurring_prepared_drafts(
    occurrence_id,campaign_id,content_id,prepared_by
  ) values (
    p_occurrence_id,v_campaign.id,v_content_id,(select auth.uid())
  );
  return v_content_id;
end;
$$;
revoke all on function public.prepare_recurring_occurrence_draft(uuid) from public,anon;
grant execute on function public.prepare_recurring_occurrence_draft(uuid) to authenticated;
comment on function public.prepare_recurring_occurrence_draft(uuid)
  is 'Creates an editable draft only; does not schedule, queue or publish.';
