-- P1: represent real multi-destination publishing outcomes without false success.
-- Browser roles cannot call reconciliation; only trusted service-role code can.
alter table public.content_items
  drop constraint if exists content_items_status_check;
alter table public.content_items
  add constraint content_items_status_check
  check (status in ('draft','approved','scheduled','published','partial','failed','archived'));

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
         count(*) filter (where status in ('queued','publishing')),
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
is 'Service-role-only, parent-locked per-destination publishing status reconciliation; no external publishing side effects.';
