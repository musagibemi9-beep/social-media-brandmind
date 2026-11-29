-- Synced from live supabase_migrations.schema_migrations (20261127103812).
-- First-class uncertain-publishing state + deterministic recovery + review queue.

alter table public.content_targets drop constraint if exists content_targets_status_check;

alter table public.content_targets
  add constraint content_targets_status_check
  check (status = any (array['queued','publishing','published','failed','canceled','needs_review']));

create index if not exists content_targets_status_updated_idx
  on public.content_targets (status, updated_at);

create index if not exists content_targets_account_queue_idx
  on public.content_targets (social_account_id, status, scheduled_at);

create or replace function public.brandmind_flag_stale_publishing(
  p_stale_after interval default '10 minutes'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
begin
  with stale as (
    update public.content_targets t
       set status     = 'needs_review',
           last_error = coalesce(t.last_error, '')
                        || case when coalesce(t.last_error,'') = '' then '' else ' ' end
                        || '[auto-flagged: provider outcome unconfirmed. Verify before retry.]',
           updated_at = now()
     where t.status = 'publishing'
       and t.updated_at < now() - p_stale_after
    returning t.id
  )
  select count(*) into v_count from stale;

  update public.operational_events e
     set status = 'resolved', resolved_at = now(), updated_at = now()
   where e.category = 'publishing'
     and e.status = 'open'
     and e.summary ilike '%remained in progress%';

  return v_count;
end;
$$;

revoke all on function public.brandmind_flag_stale_publishing(interval) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule('brandmind-publishing-reconciler')
    where exists (select 1 from cron.job where jobname = 'brandmind-publishing-reconciler');

    perform cron.schedule(
      'brandmind-publishing-reconciler',
      '*/15 * * * *',
      $cron$select public.brandmind_flag_stale_publishing('10 minutes');$cron$
    );
  end if;
exception when insufficient_privilege then
  null;
end $$;

update public.content_targets
   set status     = 'needs_review',
       last_error = coalesce(last_error, '')
                    || case when coalesce(last_error,'') = '' then '' else ' ' end
                    || '[needs manual verification 2026-11-27]',
       updated_at = now()
 where status = 'publishing'
   and updated_at < now() - interval '10 minutes';

update public.operational_events
   set status = 'resolved', resolved_at = now(), updated_at = now()
 where category = 'publishing' and status = 'open'
   and summary ilike '%remained in progress%';

create or replace view public.arstar_publishing_review_queue
with (security_invoker = true)
as
select
  t.id   as target_id, t.content_id, t.social_account_id,
  sa.platform, sa.account_name,
  t.status, t.scheduled_at, t.attempt_count, t.last_error, t.updated_at,
  b.id   as brand_id, b.name as brand_name, b.workspace_id,
  c.title as content_title,
  left(coalesce(c.caption,''), 140) as content_preview,
  now() - t.updated_at as age
from public.content_targets t
join public.social_accounts sa on sa.id = t.social_account_id
join public.brands b on b.id = sa.brand_id
left join public.content_items c on c.id = t.content_id
where t.status in ('needs_review','failed');

grant select on public.arstar_publishing_review_queue to authenticated;
