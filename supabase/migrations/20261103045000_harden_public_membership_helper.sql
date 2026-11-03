-- Move the RLS membership lookup behind an unexposed SECURITY DEFINER.
-- Keep the existing public function signature as a SECURITY INVOKER wrapper so
-- the existing policies and application calls continue to work unchanged.
create or replace function brandmind_private.is_workspace_member(target_workspace_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
  );
$$;

revoke all on function brandmind_private.is_workspace_member(uuid) from public, anon;
grant execute on function brandmind_private.is_workspace_member(uuid)
  to authenticated, service_role;

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select brandmind_private.is_workspace_member(target_workspace_id);
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated, service_role;
