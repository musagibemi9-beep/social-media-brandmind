-- DRAFT BRANCH MIGRATION: private, brand-isolated WhatsApp customer conversation model.
-- Depends on 20261120220000_whatsapp_business_multitenant_foundation.sql.
-- Apply only to a non-production environment until onboarding/privacy acceptance.
create table if not exists public.brandmind_whatsapp_conversations (
 id uuid primary key default gen_random_uuid(),
 connection_id uuid not null,
 brand_id uuid not null,
 customer_wa_id text not null check (char_length(customer_wa_id) between 5 and 40),
 customer_display_name text check (customer_display_name is null or char_length(customer_display_name)<=160),
 state text not null default 'open' check (state in ('open','pending','resolved','archived')),
 assigned_to uuid references auth.users(id) on delete set null,
 last_message_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint bm_wa_conversation_connection_fk foreign key(connection_id,brand_id)
   references public.brandmind_whatsapp_connections(id,brand_id) on delete cascade,
 unique(connection_id,customer_wa_id),
 unique(id,brand_id,connection_id)
);
create index if not exists bm_wa_conversation_list_idx
 on public.brandmind_whatsapp_conversations(brand_id,last_message_at desc nulls last,id);
alter table public.brandmind_whatsapp_conversations enable row level security;
revoke all on public.brandmind_whatsapp_conversations from public,anon,authenticated;
grant all on public.brandmind_whatsapp_conversations to service_role;
grant select on public.brandmind_whatsapp_conversations to authenticated;
drop policy if exists bm_wa_conversation_read on public.brandmind_whatsapp_conversations;
create policy bm_wa_conversation_read on public.brandmind_whatsapp_conversations
 for select to authenticated using (
   exists (select 1 from public.brands b
    where b.id=brand_id and public.is_workspace_member(b.workspace_id))
 );
-- Conversation writes and assignments MUST be performed through authenticated server
-- functions that verify team roles; direct client updates are never allowed.

create table if not exists public.brandmind_whatsapp_messages (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null,
 connection_id uuid not null,
 brand_id uuid not null,
 provider_message_id text not null check (char_length(provider_message_id) between 5 and 250),
 direction text not null check (direction in ('inbound','outbound')),
 media_type text not null check (media_type in ('text','image','video','audio','document','sticker','location','interactive','reaction','unsupported')),
 body text check (body is null or char_length(body)<=12000),
 provider_status text not null default 'received' check (provider_status in ('received','queued','sent','delivered','read','failed')),
 provider_timestamp timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint bm_wa_messages_conversation_fk foreign key(conversation_id,brand_id,connection_id)
  references public.brandmind_whatsapp_conversations(id,brand_id,connection_id) on delete cascade,
 unique(connection_id,provider_message_id)
);
create index if not exists bm_wa_messages_timeline_idx
 on public.brandmind_whatsapp_messages(conversation_id,created_at,id);
alter table public.brandmind_whatsapp_messages enable row level security;
revoke all on public.brandmind_whatsapp_messages from public,anon,authenticated;
grant all on public.brandmind_whatsapp_messages to service_role;
grant select on public.brandmind_whatsapp_messages to authenticated;
drop policy if exists bm_wa_messages_read on public.brandmind_whatsapp_messages;
create policy bm_wa_messages_read on public.brandmind_whatsapp_messages
 for select to authenticated using (
   exists (select 1 from public.brands b
    where b.id=brand_id and public.is_workspace_member(b.workspace_id))
 );
comment on table public.brandmind_whatsapp_messages is
 'Brand-scoped customer messages. Outbound sends are not enabled. Apply privacy retention, consent and media access review before production.';

create table if not exists public.brandmind_whatsapp_conversation_leads (
 brand_id uuid not null,
 conversation_id uuid not null,
 connection_id uuid not null,
 lead_id uuid not null,
 linked_at timestamptz not null default now(),
 primary key(conversation_id,lead_id),
 foreign key(conversation_id,brand_id,connection_id)
  references public.brandmind_whatsapp_conversations(id,brand_id,connection_id) on delete cascade
);
-- Tenant consistency for linked CRM leads: use an additional composite unique key,
-- then an FK that forbids linking another brand's CRM lead.
create unique index if not exists bm_crm_lead_id_brand_unique on public.brandmind_crm_leads(id,brand_id);
alter table public.brandmind_whatsapp_conversation_leads
 add constraint bm_wa_lead_same_brand_fk foreign key(lead_id,brand_id)
 references public.brandmind_crm_leads(id,brand_id) on delete cascade;
alter table public.brandmind_whatsapp_conversation_leads enable row level security;
revoke all on public.brandmind_whatsapp_conversation_leads from public,anon,authenticated;
grant all on public.brandmind_whatsapp_conversation_leads to service_role;
grant select on public.brandmind_whatsapp_conversation_leads to authenticated;
drop policy if exists bm_wa_leads_read on public.brandmind_whatsapp_conversation_leads;
create policy bm_wa_leads_read on public.brandmind_whatsapp_conversation_leads
 for select to authenticated using (
   exists (select 1 from public.brands b
    where b.id=brand_id and public.is_workspace_member(b.workspace_id))
 );
comment on table public.brandmind_whatsapp_conversation_leads is
 'Explicit CRM lead links. Foreign keys prevent cross-brand links; writes are server restricted.';
