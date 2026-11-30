-- Rollback for 20261130150000_phase3_admin_support_quotas_assistant_and_knowledge.sql

drop function if exists public.arstar_release_media_lock(uuid);
drop function if exists public.arstar_acquire_media_delete_lock(uuid, uuid, uuid, text, integer);
drop function if exists public.arstar_settle_publication_reservation(uuid, uuid, text);
drop function if exists public.arstar_reserve_publication_slots(uuid, uuid[], uuid, integer);

drop table if exists public.brand_knowledge_versions;
drop table if exists public.arstar_cse_recommendations;
drop table if exists public.arstar_user_preferences;
drop table if exists public.brandmind_support_events;
drop table if exists public.brandmind_support_messages;
drop table if exists public.arstar_billing_complaints;
drop table if exists public.arstar_workspace_restrictions;
drop table if exists public.arstar_admin_audit_logs;
drop table if exists public.arstar_platform_admins;
drop table if exists public.arstar_media_operation_locks;
drop table if exists public.arstar_publication_reservations;

alter table public.brand_knowledge
  drop column if exists category,
  drop column if exists version_no,
  drop column if exists deleted_at;

drop policy if exists arstar_assistant_runs_member_update on public.arstar_assistant_runs;
drop index if exists public.arstar_assistant_runs_ws_idem_uq;
drop index if exists public.arstar_assistant_runs_parent_idx;
drop index if exists public.arstar_assistant_runs_canceled_by_idx;
alter table public.arstar_assistant_runs drop constraint if exists arstar_assistant_runs_status_check;
alter table public.arstar_assistant_runs
  drop column if exists request_text,
  drop column if exists plan_steps,
  drop column if exists permissions_check,
  drop column if exists verification_evidence,
  drop column if exists idempotency_key,
  drop column if exists parent_run_id,
  drop column if exists canceled_at,
  drop column if exists canceled_by,
  drop column if exists retry_count,
  drop column if exists step_budget;
alter table public.arstar_assistant_runs
  add constraint arstar_assistant_runs_status_check
  check (status in ('completed', 'failed', 'planned', 'blocked'));

alter table public.brandmind_upgrade_requests
  drop column if exists status,
  drop column if exists request_type,
  drop column if exists requested_units,
  drop column if exists notes,
  drop column if exists reviewed_by,
  drop column if exists reviewed_at,
  drop column if exists review_note,
  drop column if exists updated_at;

drop index if exists public.brandmind_support_requests_ticket_number_uq;
drop index if exists public.brandmind_support_requests_ws_idx;
drop index if exists public.brandmind_support_requests_brand_idx;
drop index if exists public.brandmind_support_requests_assigned_idx;
alter table public.brandmind_support_requests drop constraint if exists brandmind_support_requests_status_check;
alter table public.brandmind_support_requests
  drop column if exists ticket_number,
  drop column if exists workspace_id,
  drop column if exists brand_id,
  drop column if exists subject,
  drop column if exists priority,
  drop column if exists assigned_to,
  drop column if exists escalated_to,
  drop column if exists resolution_summary,
  drop column if exists csat_rating,
  drop column if exists csat_comment,
  drop column if exists csat_submitted_at,
  drop column if exists first_response_at,
  drop column if exists resolved_at,
  drop column if exists closed_at,
  drop column if exists updated_at,
  drop column if exists plan_tier_snapshot;
alter table public.brandmind_support_requests
  add constraint brandmind_support_requests_status_check
  check (status in ('new', 'in_progress', 'resolved'));

-- Restore previous function definitions so a standalone single-step rollback leaves zero broken references
create or replace function public.arstar_reserve_storage(
  p_workspace_id uuid,
  p_brand_id uuid,
  p_sha256 text,
  p_bytes bigint,
  p_ttl_seconds integer default 120
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit_mb integer;
  v_max_bytes bigint;
  v_used_bytes bigint;
  v_existing_id uuid;
  v_res_id uuid;
begin
  if p_bytes is null or p_bytes < 0 then
    raise exception 'Invalid byte size for storage reservation.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.brands b where b.id = p_brand_id and b.workspace_id = p_workspace_id and b.status <> 'archived'
  ) then
    raise exception 'Brand not found or archived.' using errcode = 'P0002';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('arstar_storage:' || p_workspace_id::text));
  update public.arstar_storage_reservations set released_at = now()
   where workspace_id = p_workspace_id and released_at is null and expires_at <= now();
  select ba.id into v_existing_id from public.brand_assets ba
   where ba.brand_id = p_brand_id and ba.metadata ->> 'sha256' = p_sha256 limit 1;
  if v_existing_id is not null then
    return jsonb_build_object('reserved', true, 'deduplicated', true, 'reservationId', null, 'existingAssetId', v_existing_id);
  end if;
  v_limit_mb := public.arstar_plan_limit(p_workspace_id, 'storage_mb');
  v_used_bytes := public.arstar_workspace_storage_bytes(p_workspace_id);
  if v_limit_mb is not null then
    v_max_bytes := v_limit_mb::bigint * 1024 * 1024;
    if v_used_bytes + p_bytes > v_max_bytes then
      raise exception 'STORAGE_LIMIT_REACHED: Workspace storage allowance (% MB) exceeded.', v_limit_mb using errcode = 'P0001';
    end if;
  end if;
  insert into public.arstar_storage_reservations (workspace_id, brand_id, sha256, byte_size, expires_at)
  values (p_workspace_id, p_brand_id, p_sha256, p_bytes, now() + make_interval(secs => greatest(15, least(coalesce(p_ttl_seconds, 120), 900))))
  returning id into v_res_id;
  return jsonb_build_object('reserved', true, 'deduplicated', false, 'reservationId', v_res_id);
end;
$$;

