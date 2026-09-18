create table if not exists public.social_connection_candidates (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('facebook','instagram')),
  provider_account_id text not null,
  account_name text,
  username text,
  profile_url text,
  access_token_encrypted text not null,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  selected_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists social_connection_candidates_brand_idx on public.social_connection_candidates(brand_id, created_at desc);
alter table public.social_connection_candidates enable row level security;

create policy "social_connection_candidates_owner" on public.social_connection_candidates
for all using (user_id = auth.uid()) with check (user_id = auth.uid());