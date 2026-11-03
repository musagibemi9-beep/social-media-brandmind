-- Recurrence planning remains draft-only. Nothing here writes content_targets.
-- Apply after review; no existing content or social accounts are modified.
create table if not exists public.recurring_campaigns (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 1 and 140),
  template_caption text not null default '' check (char_length(template_caption) <= 10000),
  rule jsonb not null,
  time_zone text not null,
  local_time text not null check (local_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  start_date date not null,
  end_date date not null,
  status text not null default 'paused' check (status in ('paused','active','canceled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date and end_date <= start_date + 366)
);

create table if not exists public.recurring_draft_occurrences (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.recurring_campaigns(id) on delete cascade,
  local_date date not null,
  scheduled_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','excluded')),
  created_at timestamptz not null default now(),
  unique (campaign_id, local_date)
);
create index if not exists recurring_campaigns_brand_idx on public.recurring_campaigns(brand_id,created_at desc);
create index if not exists recurring_draft_occurrences_campaign_idx on public.recurring_draft_occurrences(campaign_id,scheduled_at);
alter table public.recurring_campaigns enable row level security;
alter table public.recurring_draft_occurrences enable row level security;

revoke all on public.recurring_campaigns, public.recurring_draft_occurrences from public, anon, authenticated;
grant select,insert on public.recurring_campaigns to authenticated;
grant update(status) on public.recurring_campaigns to authenticated;
grant select,insert on public.recurring_draft_occurrences to authenticated;

create policy recurring_campaigns_select on public.recurring_campaigns for select to authenticated using (
  exists(select 1 from public.brands b join public.workspace_members wm on wm.workspace_id=b.workspace_id
    where b.id=recurring_campaigns.brand_id and wm.user_id=(select auth.uid()))
);
create policy recurring_campaigns_insert on public.recurring_campaigns for insert to authenticated with check (
  created_by=(select auth.uid()) and status='paused'
  and exists(select 1 from public.brands b join public.workspace_members wm on wm.workspace_id=b.workspace_id
    where b.id=recurring_campaigns.brand_id and wm.user_id=(select auth.uid()))
);
create policy recurring_campaigns_update on public.recurring_campaigns for update to authenticated using (
  exists(select 1 from public.brands b join public.workspace_members wm on wm.workspace_id=b.workspace_id
    where b.id=recurring_campaigns.brand_id and wm.user_id=(select auth.uid()))
) with check (
  exists(select 1 from public.brands b join public.workspace_members wm on wm.workspace_id=b.workspace_id
    where b.id=recurring_campaigns.brand_id and wm.user_id=(select auth.uid()))
);
create policy recurring_occurrences_select on public.recurring_draft_occurrences for select to authenticated using (
  exists(select 1 from public.recurring_campaigns r join public.brands b on b.id=r.brand_id
    join public.workspace_members wm on wm.workspace_id=b.workspace_id
    where r.id=recurring_draft_occurrences.campaign_id and wm.user_id=(select auth.uid()))
);
create policy recurring_occurrences_insert on public.recurring_draft_occurrences for insert to authenticated with check (
  status='draft' and exists(select 1 from public.recurring_campaigns r join public.brands b on b.id=r.brand_id
    join public.workspace_members wm on wm.workspace_id=b.workspace_id
    where r.id=recurring_draft_occurrences.campaign_id and r.status='paused'
      and wm.user_id=(select auth.uid()))
);

-- Prevent canceled campaigns being reactivated through direct Data API writes.
create or replace function public.guard_recurring_campaign_status()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'canceled' and new.status <> 'canceled' then
    raise exception 'Canceled campaigns cannot be reactivated';
  end if;
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.guard_recurring_campaign_status() from public,anon,authenticated;
drop trigger if exists recurring_campaign_status_guard on public.recurring_campaigns;
create trigger recurring_campaign_status_guard before update on public.recurring_campaigns
for each row execute function public.guard_recurring_campaign_status();

comment on table public.recurring_draft_occurrences is
  'Draft-only recurrence candidates. No automatic publishing or content_targets dispatch.';

-- Transactional creation prevents partially saved plans.
create or replace function public.create_recurring_draft_campaign(
  p_brand_id uuid, p_name text, p_caption text, p_rule jsonb,
  p_time_zone text, p_local_time text, p_start_date date, p_end_date date,
  p_occurrences jsonb
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare new_id uuid;
begin
  if jsonb_typeof(p_occurrences) <> 'array'
     or jsonb_array_length(p_occurrences) < 1
     or jsonb_array_length(p_occurrences) > 366 then
    raise exception 'Expected 1–366 draft occurrences';
  end if;
  insert into public.recurring_campaigns(
    brand_id,created_by,name,template_caption,rule,time_zone,
    local_time,start_date,end_date,status
  ) values (
    p_brand_id,(select auth.uid()),p_name,p_caption,p_rule,p_time_zone,
    p_local_time,p_start_date,p_end_date,'paused'
  ) returning id into new_id;
  insert into public.recurring_draft_occurrences(campaign_id,local_date,scheduled_at)
  select new_id,x.local_date,x.scheduled_at
  from jsonb_to_recordset(p_occurrences) as x(local_date date, scheduled_at timestamptz)
  where x.local_date between p_start_date and p_end_date and x.scheduled_at > now();
  if (select count(*) from public.recurring_draft_occurrences where campaign_id=new_id)
      <> jsonb_array_length(p_occurrences) then
    raise exception 'All occurrences must be future dates within the chosen range';
  end if;
  return new_id;
end;
$$;
revoke all on function public.create_recurring_draft_campaign(
  uuid,text,text,jsonb,text,text,date,date,jsonb
) from public,anon;
grant execute on function public.create_recurring_draft_campaign(
  uuid,text,text,jsonb,text,text,date,date,jsonb
) to authenticated;
