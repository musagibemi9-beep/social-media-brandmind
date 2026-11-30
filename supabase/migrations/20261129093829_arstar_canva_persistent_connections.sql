-- Synced from live supabase_migrations.schema_migrations (20261129093829).
create table if not exists public.arstar_canva_connections (
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  encrypted_tokens text not null,
  refresh_lock_until timestamptz not null default '1970-01-01',
  connected_at timestamptz not null default now(),
  primary key (user_id, workspace_id)
);
alter table public.arstar_canva_connections enable row level security;
revoke all on public.arstar_canva_connections from public, anon, authenticated;
grant select, insert, update, delete on public.arstar_canva_connections to service_role;
