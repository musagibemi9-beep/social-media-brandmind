-- Synced from live supabase_migrations.schema_migrations (20261129074421).
create table if not exists public.arstar_onedrive_connections (
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  encrypted_refresh_token text not null,
  connected_at timestamptz not null default now(),
  primary key (user_id, workspace_id)
);
alter table public.arstar_onedrive_connections enable row level security;
revoke all on public.arstar_onedrive_connections from public, anon, authenticated;
grant select, insert, update, delete on public.arstar_onedrive_connections to service_role;
