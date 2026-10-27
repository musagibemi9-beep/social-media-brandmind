-- Secure, per-user persistence for BrandMind Plan Studio.
-- One JSONB state document keeps this canvas release backward-compatible
-- while the board model evolves; future shared/team boards can be normalized separately.

create table if not exists public.planning_canvas_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  boards jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint planning_canvas_states_boards_is_array
    check (jsonb_typeof(boards) = 'array')
);

alter table public.planning_canvas_states enable row level security;
revoke all on public.planning_canvas_states from anon;
grant select, insert, update, delete on public.planning_canvas_states to authenticated;

drop policy if exists "Users can view their own planning canvas" on public.planning_canvas_states;
create policy "Users can view their own planning canvas"
  on public.planning_canvas_states for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own planning canvas" on public.planning_canvas_states;
create policy "Users can create their own planning canvas"
  on public.planning_canvas_states for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own planning canvas" on public.planning_canvas_states;
create policy "Users can update their own planning canvas"
  on public.planning_canvas_states for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own planning canvas" on public.planning_canvas_states;
create policy "Users can delete their own planning canvas"
  on public.planning_canvas_states for delete to authenticated
  using ((select auth.uid()) = user_id);
