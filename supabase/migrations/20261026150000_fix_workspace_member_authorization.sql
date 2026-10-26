-- Correct workspace-member authorization predicates.
-- The previous policies accidentally compared wm.workspace_id to itself.
-- Put the SECURITY DEFINER helpers in a non-API schema to avoid exposing
-- authorization probes through PostgREST RPC endpoints.
-- A workspace owner is defined by workspaces.owner_id.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create or replace function private.is_workspace_owner(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.workspaces w
    where w.id = target_workspace_id
      and w.owner_id = (select auth.uid())
  );
$function$;

create or replace function private.is_workspace_admin(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.is_workspace_owner(target_workspace_id)
    or exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = target_workspace_id
        and wm.user_id = (select auth.uid())
        and wm.role = 'admin'
    );
$function$;

revoke execute on function private.is_workspace_owner(uuid)
from public, anon;
grant execute on function private.is_workspace_owner(uuid)
to authenticated, service_role;

revoke execute on function private.is_workspace_admin(uuid)
from public, anon;
grant execute on function private.is_workspace_admin(uuid)
to authenticated, service_role;

-- Membership identity belongs to the workspace system. Client-side updates
-- may change the role only; user_id and workspace_id cannot be reassigned.
revoke update on table public.workspace_members from authenticated;
grant update (role) on table public.workspace_members to authenticated;

drop policy if exists workspace_members_insert_owner_admin
on public.workspace_members;
create policy workspace_members_insert_owner_admin
on public.workspace_members
for insert
to authenticated
with check (
  private.is_workspace_admin(workspace_id)
  and (
    role <> 'owner'
    or (
      user_id = (
        select w.owner_id
        from public.workspaces w
        where w.id = workspace_members.workspace_id
      )
      and private.is_workspace_owner(workspace_id)
    )
  )
);

drop policy if exists workspace_members_update_owner_admin
on public.workspace_members;
create policy workspace_members_update_owner_admin
on public.workspace_members
for update
to authenticated
using (
  private.is_workspace_admin(workspace_id)
  and user_id <> (
    select w.owner_id
    from public.workspaces w
    where w.id = workspace_members.workspace_id
  )
  and user_id <> (select auth.uid())
)
with check (
  private.is_workspace_admin(workspace_id)
  and user_id <> (
    select w.owner_id
    from public.workspaces w
    where w.id = workspace_members.workspace_id
  )
  and user_id <> (select auth.uid())
  and role <> 'owner'
);

drop policy if exists workspace_members_delete_owner_admin
on public.workspace_members;
create policy workspace_members_delete_owner_admin
on public.workspace_members
for delete
to authenticated
using (
  private.is_workspace_admin(workspace_id)
  and user_id <> (
    select w.owner_id
    from public.workspaces w
    where w.id = workspace_members.workspace_id
  )
);
