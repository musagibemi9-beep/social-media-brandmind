-- Private, per-brand CRM lead pipeline. No public intake or messaging enabled.
create table if not exists public.brandmind_crm_leads (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  contact_name text not null check (char_length(btrim(contact_name)) between 2 and 140),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  company text check (company is null or char_length(company) <= 140),
  source text not null default 'manual' check (source in ('manual','website','social','referral','other')),
  stage text not null default 'new' check (stage in ('new','contacted','qualified','proposal','won','lost')),
  notes text check (notes is null or char_length(notes) <= 3000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists brandmind_crm_leads_brand_stage_idx on public.brandmind_crm_leads (brand_id,stage,created_at desc);
alter table public.brandmind_crm_leads enable row level security;
revoke all on public.brandmind_crm_leads from anon;
grant select,insert,update on public.brandmind_crm_leads to authenticated;
grant all on public.brandmind_crm_leads to service_role;

drop policy if exists brandmind_crm_leads_read on public.brandmind_crm_leads;
create policy brandmind_crm_leads_read on public.brandmind_crm_leads for select to authenticated
using (exists (select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));

drop policy if exists brandmind_crm_leads_create on public.brandmind_crm_leads;
create policy brandmind_crm_leads_create on public.brandmind_crm_leads for insert to authenticated
with check (created_by=(select auth.uid()) and exists (select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));

drop policy if exists brandmind_crm_leads_update on public.brandmind_crm_leads;
create policy brandmind_crm_leads_update on public.brandmind_crm_leads for update to authenticated
using (exists (select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)))
with check (exists (select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));

comment on table public.brandmind_crm_leads is 'Private brand-isolated leads with manual intake and pipeline stages. No automatic messaging or ad audience exports.';
