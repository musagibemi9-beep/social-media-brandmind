-- CRM contact activity and private email drafts; no outbound messaging.
create table public.brandmind_crm_contact_events (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null,
 lead_id uuid not null,
 kind text not null check(kind in ('note','opt_out')),
 body text not null check(char_length(btrim(body)) between 1 and 2000),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 foreign key(lead_id,brand_id) references public.brandmind_crm_leads(id,brand_id) on delete cascade
);
create index crm_contact_events_lead_idx on public.brandmind_crm_contact_events(brand_id,lead_id,created_at desc);
alter table public.brandmind_crm_contact_events enable row level security;
revoke all on public.brandmind_crm_contact_events from public,anon,authenticated;
grant select on public.brandmind_crm_contact_events to authenticated;
grant insert(brand_id,lead_id,kind,body,created_by) on public.brandmind_crm_contact_events to authenticated;
grant all on public.brandmind_crm_contact_events to service_role;
create policy crm_contact_events_read on public.brandmind_crm_contact_events for select to authenticated
using(exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));
create policy crm_contact_events_add on public.brandmind_crm_contact_events for insert to authenticated
with check(created_by=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and b.status<>'archived' and public.is_workspace_member(b.workspace_id)));
create table public.brandmind_crm_email_drafts (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null,
 lead_id uuid not null,
 subject text not null check(char_length(btrim(subject)) between 1 and 200),
 body text not null check(char_length(btrim(body)) between 1 and 8000),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(lead_id,brand_id) references public.brandmind_crm_leads(id,brand_id) on delete cascade
);
create index crm_email_drafts_lead_idx on public.brandmind_crm_email_drafts(brand_id,lead_id,created_at desc);
alter table public.brandmind_crm_email_drafts enable row level security;
revoke all on public.brandmind_crm_email_drafts from public,anon,authenticated;
grant select on public.brandmind_crm_email_drafts to authenticated;
grant insert(brand_id,lead_id,subject,body,created_by) on public.brandmind_crm_email_drafts to authenticated;
grant update(subject,body,updated_at) on public.brandmind_crm_email_drafts to authenticated;
grant all on public.brandmind_crm_email_drafts to service_role;
create policy crm_email_drafts_read on public.brandmind_crm_email_drafts for select to authenticated
using(created_by=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));
create policy crm_email_drafts_add on public.brandmind_crm_email_drafts for insert to authenticated
with check(created_by=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and b.status<>'archived' and public.is_workspace_member(b.workspace_id)));
create policy crm_email_drafts_update on public.brandmind_crm_email_drafts for update to authenticated
using(created_by=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and b.status<>'archived' and public.is_workspace_member(b.workspace_id)))
with check(created_by=(select auth.uid()) and exists(select 1 from public.brands b where b.id=brand_id and b.status<>'archived' and public.is_workspace_member(b.workspace_id)));
comment on table public.brandmind_crm_contact_events is 'Append-only internal activity. Any recorded opt-out blocks future outreach; no opt-in or send feature.';
comment on table public.brandmind_crm_email_drafts is 'Author-private internal drafts only. No sender, provider, queue or delivery.';
