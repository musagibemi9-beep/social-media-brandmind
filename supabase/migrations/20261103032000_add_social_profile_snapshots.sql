-- Public Bluesky follower snapshots. Accessible only to service_role; workspace
-- membership is checked by the dashboard before server-side reads.
create table if not exists public.social_profile_snapshots (
  social_account_id uuid not null references public.social_accounts(id) on delete cascade,
  snapshot_date date not null,
  followers_count integer not null check (followers_count >= 0),
  follows_count integer check (follows_count is null or follows_count >= 0),
  posts_count integer check (posts_count is null or posts_count >= 0),
  source text not null default 'bluesky-public-appview',
  collected_at timestamptz not null default now(),
  primary key (social_account_id,snapshot_date)
);
create index if not exists social_profile_snapshots_date_idx
  on public.social_profile_snapshots (snapshot_date desc);
alter table public.social_profile_snapshots enable row level security;
revoke all on public.social_profile_snapshots from public, anon, authenticated;
grant select, insert, update on public.social_profile_snapshots to service_role;
