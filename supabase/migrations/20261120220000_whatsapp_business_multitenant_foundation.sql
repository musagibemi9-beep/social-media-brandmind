-- DRAFT FOR BRANCH TESTING ONLY. Do not apply to production before WhatsApp module acceptance.
-- Provider accounts are provisioned by verified server authorization; no direct authenticated writes.
create table if not exists public.brandmind_whatsapp_connections (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null references public.brands(id) on delete cascade,
 waba_id text not null check (length(waba_id) between 5 and 100),
 phone_number_id text not null unique check (length(phone_number_id) between 5 and 100),
 display_phone_number text check (display_phone_number is null or length(display_phone_number) <= 40),
 status text not null default 'pending' check (status in ('pending','connected','revoked','error')),
 onboarded_by uuid references auth.users(id),
 verified_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (id, brand_id),
 check (status <> 'connected' or verified_at is not null)
);
create index if not exists bm_whatsapp_brand_idx on public.brandmind_whatsapp_connections(brand_id);
alter table public.brandmind_whatsapp_connections enable row level security;
revoke all on public.brandmind_whatsapp_connections from public, anon, authenticated;
grant all on public.brandmind_whatsapp_connections to service_role;
-- Authenticated users can only read the brand connection identities. Secrets are stored elsewhere.
grant select (id,brand_id,waba_id,phone_number_id,display_phone_number,status,verified_at,created_at,updated_at) on public.brandmind_whatsapp_connections to authenticated;
drop policy if exists bm_whatsapp_connection_read on public.brandmind_whatsapp_connections;
create policy bm_whatsapp_connection_read on public.brandmind_whatsapp_connections
 for select to authenticated using (
  exists (select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id))
 );
comment on table public.brandmind_whatsapp_connections is 'Provider-verified business phone to BrandMind brand mapping; provision by server only.';

create table if not exists public.brandmind_whatsapp_inbound_events (
 id uuid primary key default gen_random_uuid(),
 connection_id uuid not null,
 brand_id uuid not null,
 event_key text not null check (length(event_key) between 20 and 128),
 event_type text not null default 'change' check (length(event_type) <= 80),
 payload jsonb not null check (jsonb_typeof(payload) = 'object'),
 status text not null default 'pending' check (status in ('pending','processing','processed','failed')),
 received_at timestamptz not null default now(),
 processed_at timestamptz,
 constraint bm_whatsapp_event_connection_fk foreign key(connection_id,brand_id)
   references public.brandmind_whatsapp_connections(id,brand_id) on delete cascade,
 unique(connection_id,event_key)
);
create index if not exists bm_whatsapp_event_queue_idx on public.brandmind_whatsapp_inbound_events(status,received_at) where status in ('pending','failed');
alter table public.brandmind_whatsapp_inbound_events enable row level security;
revoke all on public.brandmind_whatsapp_inbound_events from public, anon, authenticated;
grant all on public.brandmind_whatsapp_inbound_events to service_role;
comment on table public.brandmind_whatsapp_inbound_events is 'Private, idempotent webhook staging. Apply payload retention and processor permissions before enabling production receiver.';
