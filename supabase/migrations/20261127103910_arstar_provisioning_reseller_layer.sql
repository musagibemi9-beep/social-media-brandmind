-- Synced from live supabase_migrations.schema_migrations (20261127103910).
-- ARSTARCOM provisioning on signup + brand slots guard + reseller (white-label) layer.

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_display text;
  v_ws_id   uuid;
  v_slug    text;
begin
  v_display := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email,''), '@', 1), ''),
    'New workspace');

  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, v_display)
  on conflict (id) do update
    set email = excluded.email,
        display_name = coalesce(public.profiles.display_name, excluded.display_name),
        updated_at = now();

  if exists (select 1 from public.workspace_members where user_id = new.id) then
    return new;
  end if;

  v_slug := trim(both '-' from lower(regexp_replace(v_display, '[^a-zA-Z0-9]+', '-', 'g')));
  if v_slug is null or v_slug = '' then v_slug := 'workspace'; end if;
  if exists (select 1 from public.workspaces w where w.slug = v_slug) then
    v_slug := v_slug || '-' || substr(replace(new.id::text,'-',''), 1, 6);
  end if;

  insert into public.workspaces (name, slug, owner_id)
  values (v_display, v_slug, new.id) returning id into v_ws_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_ws_id, new.id, 'owner');

  insert into public.brands (workspace_id, name, slug, created_by, status)
  values (v_ws_id, v_display, v_slug, new.id, 'draft');

  insert into public.brandmind_workspace_subscriptions
    (workspace_id, plan_key, account_limit, payment_status, onboarding_intent, primary_goal)
  values (v_ws_id, 'free', 4, 'free',
          new.raw_user_meta_data ->> 'intent',
          new.raw_user_meta_data ->> 'goal')
  on conflict (workspace_id) do nothing;

  return new;
end;
$$;

create or replace function public.brandmind_guard_brand_slots()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_limit integer;
  v_count integer;
begin
  v_limit := public.arstar_plan_limit(new.workspace_id, 'brands');
  if v_limit is null then return new; end if;
  select count(*) into v_count from public.brands where workspace_id = new.workspace_id;
  if v_count >= v_limit then
    raise exception 'This workspace has reached its brand limit (% of %).', v_count, v_limit
      using errcode = 'P0001', hint = 'Upgrade the plan to add more brands.';
  end if;
  return new;
end;
$$;

drop trigger if exists brandmind_guard_brand_slots_trigger on public.brands;
create trigger brandmind_guard_brand_slots_trigger
  before insert on public.brands
  for each row execute function public.brandmind_guard_brand_slots();

create table if not exists public.arstar_reseller_orgs (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null references auth.users(id) on delete cascade,
  name                  text not null,
  slug                  text not null unique,
  custom_domain         text unique,
  logo_url              text,
  primary_color         text default '#6500D4',
  accent_color          text default '#FF8A00',
  support_email         text,
  wholesale_pct         integer not null default 50,
  max_client_workspaces integer,
  status                text not null default 'pending'
                        check (status in ('pending','active','suspended')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

alter table public.arstar_reseller_orgs enable row level security;

drop policy if exists arstar_reseller_orgs_owner on public.arstar_reseller_orgs;
create policy arstar_reseller_orgs_owner on public.arstar_reseller_orgs
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

alter table public.workspaces
  add column if not exists reseller_org_id uuid references public.arstar_reseller_orgs(id) on delete set null,
  add column if not exists white_label boolean not null default false;

drop policy if exists workspaces_reseller_read on public.workspaces;
create policy workspaces_reseller_read on public.workspaces
  for select to authenticated
  using (exists (select 1 from public.arstar_reseller_orgs r
                  where r.id = workspaces.reseller_org_id
                    and r.owner_id = (select auth.uid())));

insert into public.brandmind_workspace_subscriptions (workspace_id, plan_key, account_limit, payment_status)
select w.id, 'free', 4, 'free'
  from public.workspaces w
 where not exists (select 1 from public.brandmind_workspace_subscriptions s where s.workspace_id = w.id);
