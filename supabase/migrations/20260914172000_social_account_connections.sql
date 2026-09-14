create table if not exists public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  platform text not null check (platform in ('facebook','instagram','linkedin','bluesky')),
  provider_account_id text not null,
  account_name text,
  username text,
  profile_url text,
  status text not null default 'connected' check (status in ('connected','expired','revoked','error','disconnected')),
  access_token_encrypted text,
  refresh_token_encrypted text,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, platform, provider_account_id)
);

create table if not exists public.social_oauth_states (
  id uuid primary key default gen_random_uuid(),
  state text not null unique,
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('facebook','instagram','linkedin','bluesky')),
  redirect_uri text not null,
  code_verifier text,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists social_accounts_brand_idx on public.social_accounts(brand_id);
create index if not exists social_oauth_states_state_idx on public.social_oauth_states(state);
create index if not exists social_oauth_states_expires_idx on public.social_oauth_states(expires_at);

alter table public.social_accounts enable row level security;
alter table public.social_oauth_states enable row level security;

create policy "social_accounts_workspace_read" on public.social_accounts
for select using (
  exists (
    select 1
    from public.brands b
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where b.id = social_accounts.brand_id and wm.user_id = auth.uid()
  )
);

create policy "social_accounts_workspace_write" on public.social_accounts
for all using (
  exists (
    select 1
    from public.brands b
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where b.id = social_accounts.brand_id and wm.user_id = auth.uid()
  )
) with check (
  exists (
    select 1
    from public.brands b
    join public.workspace_members wm on wm.workspace_id = b.workspace_id
    where b.id = social_accounts.brand_id and wm.user_id = auth.uid()
  )
);

create policy "social_oauth_states_owner" on public.social_oauth_states
for select using (user_id = auth.uid());

create policy "social_oauth_states_insert" on public.social_oauth_states
for insert with check (user_id = auth.uid());

create policy "social_oauth_states_update" on public.social_oauth_states
for update using (user_id = auth.uid()) with check (user_id = auth.uid());
