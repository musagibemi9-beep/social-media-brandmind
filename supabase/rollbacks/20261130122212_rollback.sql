-- Rollback for 20261201100000_brand_level_quotas_storage_reservations_and_entitlement_audit.sql

drop function if exists public.arstar_release_storage_reservation(uuid);
drop function if exists public.arstar_reserve_storage(uuid, uuid, text, bigint, integer);
drop function if exists public.arstar_brand_account_limit(uuid);

drop table if exists public.arstar_customer_success_events;
drop table if exists public.arstar_assistant_runs;
drop table if exists public.arstar_storage_reservations;
drop table if exists public.arstar_workspace_custom_policies;
drop table if exists public.arstar_grant_audit_log;

alter table public.brandmind_crm_leads
  drop column if exists outcome_type,
  drop column if exists outcome_value,
  drop column if exists outcome_currency,
  drop column if exists outcome_notes,
  drop column if exists outcome_recorded_at,
  drop column if exists next_action;

alter table public.arstar_extension_grants
  drop constraint if exists arstar_extension_grants_scope_consistency_check;
drop index if exists public.arstar_extension_grants_target_brand_idx;
drop index if exists public.arstar_extension_grants_granted_by_idx;
alter table public.arstar_extension_grants
  drop column if exists scope_type,
  drop column if exists target_brand_id,
  drop column if exists renewal_status,
  drop column if exists granted_by,
  drop column if exists grant_reason,
  drop column if exists audit_note;

-- Restore prior 20261129140000 functions so chained rollbacks execute cleanly
create or replace function public.arstar_workspace_storage_bytes(p_workspace_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_bytes bigint;
begin
  if (select auth.role()) = 'authenticated'
     and not public.is_workspace_member(p_workspace_id) then
    raise exception 'Not authorized for workspace.' using errcode = '42501';
  end if;
  if to_regclass('storage.objects') is null then
    raise exception 'STORAGE_ACCOUNTING_UNAVAILABLE: storage.objects table is unavailable.' using errcode = 'P0001';
  end if;
  select coalesce(
    sum(case when (o.metadata ->> 'size') ~ '^[0-9]+$' then (o.metadata ->> 'size')::bigint else 0::bigint end),
    0::bigint
  ) into v_bytes
  from storage.objects o
  where o.bucket_id in ('brandmind-media', 'arstar-media-staging')
    and ((storage.foldername(o.name))[1] = p_workspace_id::text
      or exists (select 1 from public.brands b where b.workspace_id = p_workspace_id and b.id::text = (storage.foldername(o.name))[1]));
  return coalesce(v_bytes, 0::bigint);
end;
$$;
