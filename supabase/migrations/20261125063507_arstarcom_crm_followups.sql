-- Private internal CRM follow-up tasks. No message sending.
create table public.brandmind_crm_followups (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null,
 lead_id uuid not null,
 title text not null check (char_length(btrim(title)) between 1 and 160),
 due_on date not null,
 assigned_to uuid not null references auth.users(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete cascade,
 status text not null default 'open' check (status in ('open','done')),
 created_at timestamptz not null default now(),
 completed_at timestamptz,
 constraint crm_followup_same_brand foreign key(lead_id,brand_id) references public.brandmind_crm_leads(id,brand_id) on delete cascade,
 constraint crm_followup_completion check ((status='done')=(completed_at is not null))
);
create index crm_followup_brand_due_idx on public.brandmind_crm_followups(brand_id,status,due_on,id);
create index crm_followup_lead_idx on public.brandmind_crm_followups(lead_id,brand_id);
alter table public.brandmind_crm_followups enable row level security;
revoke all on public.brandmind_crm_followups from public,anon,authenticated;
grant select on public.brandmind_crm_followups to authenticated;
grant insert (brand_id,lead_id,title,due_on,assigned_to,created_by) on public.brandmind_crm_followups to authenticated;
grant update (status,completed_at) on public.brandmind_crm_followups to authenticated;
grant all on public.brandmind_crm_followups to service_role;
create policy crm_followup_read on public.brandmind_crm_followups for select to authenticated
using (exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));
create policy crm_followup_create on public.brandmind_crm_followups for insert to authenticated
with check (created_by=(select auth.uid()) and assigned_to=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and b.status<>'archived' and public.is_workspace_member(b.workspace_id)));
create policy crm_followup_update on public.brandmind_crm_followups for update to authenticated
using (assigned_to=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and b.status<>'archived' and public.is_workspace_member(b.workspace_id)))
with check (assigned_to=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and b.status<>'archived' and public.is_workspace_member(b.workspace_id)));
comment on table public.brandmind_crm_followups is 'Internal self-assigned follow-up tasks; no messaging or external automation.';
