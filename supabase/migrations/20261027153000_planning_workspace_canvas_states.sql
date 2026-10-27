-- Workspace-scoped Plan Studio persistence.
-- Keep planning_canvas_states as a per-user legacy/fallback store during migration.

create table if not exists public.planning_workspace_canvas_states (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  boards jsonb not null default '[]'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint planning_workspace_canvas_states_boards_is_array
    check (jsonb_typeof(boards) = 'array')
);

create index if not exists planning_workspace_canvas_states_updated_by_idx
  on public.planning_workspace_canvas_states(updated_by);

alter table public.planning_workspace_canvas_states enable row level security;
revoke all on public.planning_workspace_canvas_states from public, anon;
grant select, insert, update, delete on public.planning_workspace_canvas_states to authenticated;

drop policy if exists planning_workspace_canvas_states_select_member on public.planning_workspace_canvas_states;
create policy planning_workspace_canvas_states_select_member
  on public.planning_workspace_canvas_states for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists planning_workspace_canvas_states_insert_member on public.planning_workspace_canvas_states;
create policy planning_workspace_canvas_states_insert_member
  on public.planning_workspace_canvas_states for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and updated_by = (select auth.uid()));

drop policy if exists planning_workspace_canvas_states_update_member on public.planning_workspace_canvas_states;
create policy planning_workspace_canvas_states_update_member
  on public.planning_workspace_canvas_states for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id) and updated_by = (select auth.uid()));

drop policy if exists planning_workspace_canvas_states_delete_member on public.planning_workspace_canvas_states;
create policy planning_workspace_canvas_states_delete_member
  on public.planning_workspace_canvas_states for delete to authenticated
  using (public.is_workspace_member(workspace_id));

create or replace function public.set_planning_workspace_canvas_state_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists planning_workspace_canvas_state_updated_at on public.planning_workspace_canvas_states;
create trigger planning_workspace_canvas_state_updated_at
  before update on public.planning_workspace_canvas_states
  for each row execute function public.set_planning_workspace_canvas_state_updated_at();

revoke execute on function public.set_planning_workspace_canvas_state_updated_at() from public, anon, authenticated;
grant execute on function public.set_planning_workspace_canvas_state_updated_at() to service_role;
