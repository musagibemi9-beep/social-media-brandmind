-- DRAFT BRANCH ONLY: WhatsApp Embedded Signup one-use sessions and encrypted token storage.
-- Never apply to production until Meta business verification and acceptance testing.
create table if not exists public.brandmind_whatsapp_signup_sessions(
 id uuid primary key default gen_random_uuid(),
 state_hash text not null unique check (char_length(state_hash)=64),
 brand_id uuid not null references public.brands(id) on delete cascade,
 initiated_by uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','consuming','completed','failed')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '10 minutes',
 consumed_at timestamptz, completed_at timestamptz
);
create index if not exists bm_wa_signup_expires_idx on public.brandmind_whatsapp_signup_sessions(expires_at);
alter table public.brandmind_whatsapp_signup_sessions enable row level security;
revoke all on public.brandmind_whatsapp_signup_sessions from public,anon,authenticated;
grant all on public.brandmind_whatsapp_signup_sessions to service_role;

create table if not exists public.brandmind_whatsapp_connection_secrets(
 connection_id uuid primary key references public.brandmind_whatsapp_connections(id) on delete cascade,
 access_token_encrypted text not null check(char_length(access_token_encrypted)>24),
 updated_at timestamptz not null default now()
);
alter table public.brandmind_whatsapp_connection_secrets enable row level security;
revoke all on public.brandmind_whatsapp_connection_secrets from public,anon,authenticated;
grant all on public.brandmind_whatsapp_connection_secrets to service_role;
