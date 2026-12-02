-- Synced from live supabase_migrations.schema_migrations (20261127103847).
-- ARSTARCOM plan catalogue (part 1 of commercial core).

create table if not exists public.arstar_plans (
  key                   text primary key,
  name                  text not null,
  tagline               text,
  monthly_usd_cents     integer,
  yearly_usd_cents      integer,
  brand_limit           integer,
  account_limit         integer,
  seat_limit            integer,
  publication_limit     integer,
  ai_action_limit       integer,
  storage_mb            integer,
  report_run_limit      integer,
  campaign_limit        integer,
  workflow_capacity     integer,
  feature_flags         jsonb not null default '{}'::jsonb,
  sort_order            integer not null default 0,
  is_public             boolean not null default true,
  is_reseller_tier      boolean not null default false,
  reseller_discount_pct integer not null default 0,
  created_at            timestamptz not null default now()
);

alter table public.arstar_plans enable row level security;

drop policy if exists arstar_plans_read on public.arstar_plans;
create policy arstar_plans_read on public.arstar_plans
  for select to anon, authenticated using (is_public);

insert into public.arstar_plans
  (key, name, tagline, monthly_usd_cents, yearly_usd_cents, brand_limit, account_limit, seat_limit,
   publication_limit, ai_action_limit, storage_mb, report_run_limit, campaign_limit, workflow_capacity,
   feature_flags, sort_order, is_public, is_reseller_tier, reseller_discount_pct)
values
  ('free','Free / Manage','Everything you need to run one brand well.',0,0,1,4,1,60,50,100,5,0,0,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"brand_brain":false,"approvals":false,"mcp_access":false,"white_label":false,"best_time":true,"link_in_bio":true}',1,true,false,0),
  ('pro','Pro / Grow','For creators and small businesses posting every week.',999,9900,3,8,2,300,1000,10240,50,15,5,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"brand_brain":true,"approvals":false,"mcp_access":true,"white_label":false,"best_time":true,"link_in_bio":true}',2,true,false,0),
  ('plus','Plus / Scale','For agencies and teams running many brands.',4999,49900,15,25,10,1500,5000,40960,250,75,30,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"brand_brain":true,"approvals":true,"mcp_access":true,"white_label":false,"best_time":true,"link_in_bio":true,"client_portal":true}',3,true,false,0),
  ('custom','Custom / Convert','CRM, conversion analytics and bespoke integrations.',null,null,null,null,null,null,null,null,null,null,null,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"brand_brain":true,"approvals":true,"mcp_access":true,"white_label":true,"best_time":true,"link_in_bio":true,"client_portal":true,"crm":true}',4,true,false,0),
  ('reseller','Reseller / White-label','Sell ARSTARCOM under your own brand.',null,null,null,null,null,null,null,null,null,null,null,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"brand_brain":true,"approvals":true,"mcp_access":true,"white_label":true,"best_time":true,"link_in_bio":true,"client_portal":true,"crm":true}',5,false,true,50),
  ('legacy','Legacy','Grandfathered workspace. Preserved, never downgraded.',0,0,5,8,5,null,500,10240,50,15,5,
   '{"free_insights":true,"manual_core":true,"csv_export":true,"brand_brain":true,"approvals":false,"mcp_access":true,"white_label":false,"best_time":true,"link_in_bio":true}',6,false,false,0)
on conflict (key) do update set
  name = excluded.name, tagline = excluded.tagline,
  monthly_usd_cents = excluded.monthly_usd_cents, yearly_usd_cents = excluded.yearly_usd_cents,
  brand_limit = excluded.brand_limit, account_limit = excluded.account_limit, seat_limit = excluded.seat_limit,
  publication_limit = excluded.publication_limit, ai_action_limit = excluded.ai_action_limit,
  storage_mb = excluded.storage_mb, report_run_limit = excluded.report_run_limit,
  campaign_limit = excluded.campaign_limit, workflow_capacity = excluded.workflow_capacity,
  feature_flags = excluded.feature_flags, sort_order = excluded.sort_order,
  is_public = excluded.is_public, is_reseller_tier = excluded.is_reseller_tier,
  reseller_discount_pct = excluded.reseller_discount_pct;
