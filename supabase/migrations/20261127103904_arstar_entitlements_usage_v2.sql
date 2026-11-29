-- Synced from live supabase_migrations.schema_migrations (20261127103904).
-- ARSTARCOM entitlement + usage service (part 2, aligned with existing constraints).

alter table public.brandmind_workspace_subscriptions drop constraint if exists brandmind_workspace_subscriptions_plan_key_check;
alter table public.brandmind_workspace_subscriptions
  add constraint brandmind_workspace_subscriptions_plan_key_check
  check (plan_key = any (array['free','pro','plus','custom','reseller','legacy','creator','studio']));

alter table public.brandmind_workspace_subscriptions drop constraint if exists brandmind_workspace_subscriptions_payment_status_check;
alter table public.brandmind_workspace_subscriptions
  add constraint brandmind_workspace_subscriptions_payment_status_check
  check (payment_status = any (array['not_configured','pending','active','past_due','cancelled','free','grandfathered','trialing']));

alter table public.brandmind_workspace_subscriptions
  add column if not exists billing_provider   text,
  add column if not exists billing_interval   text default 'month',
  add column if not exists trial_ends_at      timestamptz,
  add column if not exists grace_ends_at      timestamptz,
  add column if not exists canceled_at        timestamptz,
  add column if not exists seats              integer,
  add column if not exists reseller_org_id    uuid,
  add column if not exists onboarding_intent text,
  add column if not exists primary_goal       text;

insert into public.brandmind_workspace_subscriptions (workspace_id, plan_key, account_limit, payment_status)
select w.id, 'free', 4, 'free'
  from public.workspaces w
 where not exists (select 1 from public.brandmind_workspace_subscriptions s where s.workspace_id = w.id);

update public.brandmind_workspace_subscriptions
   set account_limit = coalesce(account_limit, 8), updated_at = now()
 where plan_key = 'legacy' and account_limit is null;

create table if not exists public.arstar_usage_counters (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  metric       text not null,
  period_start date not null,
  used         bigint not null default 0,
  updated_at   timestamptz not null default now(),
  primary key (workspace_id, metric, period_start)
);

alter table public.arstar_usage_counters enable row level security;

drop policy if exists arstar_usage_counters_read on public.arstar_usage_counters;
create policy arstar_usage_counters_read on public.arstar_usage_counters
  for select to authenticated using (public.is_workspace_member(workspace_id));

create or replace function public.arstar_plan_for(p_workspace_id uuid)
returns public.arstar_plans
language sql stable security definer set search_path = ''
as $$
  select p.* from public.brandmind_workspace_subscriptions s
    join public.arstar_plans p on p.key = coalesce(s.plan_key, 'free')
   where s.workspace_id = p_workspace_id limit 1;
$$;

create or replace function public.arstar_plan_limit(p_workspace_id uuid, p_metric text)
returns integer
language sql stable security definer set search_path = ''
as $$
  select case p_metric
           when 'brands'       then (public.arstar_plan_for(p_workspace_id)).brand_limit
           when 'accounts'     then (public.arstar_plan_for(p_workspace_id)).account_limit
           when 'seats'        then (public.arstar_plan_for(p_workspace_id)).seat_limit
           when 'publications' then (public.arstar_plan_for(p_workspace_id)).publication_limit
           when 'ai_actions'   then (public.arstar_plan_for(p_workspace_id)).ai_action_limit
           when 'storage_mb'   then (public.arstar_plan_for(p_workspace_id)).storage_mb
           when 'reports'      then (public.arstar_plan_for(p_workspace_id)).report_run_limit
           when 'campaigns'    then (public.arstar_plan_for(p_workspace_id)).campaign_limit
           else null end;
$$;

create or replace function public.arstar_usage_this_period(p_workspace_id uuid, p_metric text)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce(used,0) from public.arstar_usage_counters
   where workspace_id = p_workspace_id and metric = p_metric
     and period_start = date_trunc('month', now())::date;
$$;

create or replace function public.arstar_entitlement(p_workspace_id uuid, p_feature text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((public.arstar_plan_for(p_workspace_id)).feature_flags ->> p_feature, 'false')::boolean;
$$;

create or replace function public.arstar_assert_entitlement(p_workspace_id uuid, p_metric text, p_qty integer default 1)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_limit integer := public.arstar_plan_limit(p_workspace_id, p_metric);
  v_used  bigint  := public.arstar_usage_this_period(p_workspace_id, p_metric);
begin
  if v_limit is null then return; end if;
  if v_used + p_qty > v_limit then
    raise exception 'ARSTARCOM plan limit reached for % (% of % used).', p_metric, v_used, v_limit
      using errcode = 'P0001', hint = 'Upgrade the plan or buy a capacity extension.';
  end if;
end;
$$;

create or replace function public.arstar_consume(p_workspace_id uuid, p_metric text, p_qty integer default 1)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_used bigint;
begin
  perform public.arstar_assert_entitlement(p_workspace_id, p_metric, p_qty);
  insert into public.arstar_usage_counters (workspace_id, metric, period_start, used)
  values (p_workspace_id, p_metric, date_trunc('month', now())::date, p_qty)
  on conflict (workspace_id, metric, period_start)
    do update set used = public.arstar_usage_counters.used + excluded.used, updated_at = now()
  returning used into v_used;
  return v_used;
end;
$$;

create or replace function public.arstar_usage_increment(p_workspace_id uuid, p_metric text, p_period_start date, p_qty integer default 1)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_used bigint;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'arstar_usage_increment requires a positive quantity';
  end if;
  insert into public.arstar_usage_counters (workspace_id, metric, period_start, used)
  values (p_workspace_id, p_metric, p_period_start, p_qty)
  on conflict (workspace_id, metric, period_start)
    do update set used = public.arstar_usage_counters.used + excluded.used,
                  updated_at = now()
  returning used into v_used;
  return v_used;
end;
$$;

grant execute on function public.arstar_plan_for(uuid) to authenticated;
grant execute on function public.arstar_plan_limit(uuid, text) to authenticated;
grant execute on function public.arstar_usage_this_period(uuid, text) to authenticated;
grant execute on function public.arstar_entitlement(uuid, text) to authenticated;
revoke all on function public.arstar_assert_entitlement(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.arstar_consume(uuid, text, integer) from public, anon, authenticated;
