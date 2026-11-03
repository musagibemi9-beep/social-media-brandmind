-- P0: Scope all workspace membership mutations to the target workspace.
-- The former wm.workspace_id = wm.workspace_id comparison was tautological
-- and could authorize a member of workspace A to change membership in B.
-- The helpers run in a non-exposed schema, check auth.uid() explicitly, and
-- avoid querying workspace_members through its own RLS policy.
create schema if not exists brandmind_private;
revoke all on schema brandmind_private from public, anon, authenticated;
grant usage on schema brandmind_private to authenticated, service_role;

create or replace function brandmind_private.is_workspace_owner(target_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.workspaces w
    where w.id = target_workspace_id
      and w.owner_id = (select auth.uid())
  );
$$;

create or replace function brandmind_private.is_workspace_admin(target_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role = 'admin'
  );
$$;

revoke all on function brandmind_private.is_workspace_owner(uuid) from public, anon;
revoke all on function brandmind_private.is_workspace_admin(uuid) from public, anon;
grant execute on function brandmind_private.is_workspace_owner(uuid) to authenticated, service_role;
grant execute on function brandmind_private.is_workspace_admin(uuid) to authenticated, service_role;

-- Prevent owner impersonation and moving membership rows between workspaces.
-- Owner transfer requires an explicit, separate audited procedure (not UPDATE).
create or replace function brandmind_private.protect_workspace_members()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  canonical_owner uuid;
begin
  if tg_op = 'INSERT' then
    if new.role = 'owner' then
      select w.owner_id into canonical_owner from public.workspaces w where w.id = new.workspace_id;
      if new.user_id is distinct from canonical_owner then
        raise exception 'Only the canonical workspace owner can hold the owner role.'
          using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.workspace_id is distinct from old.workspace_id
       or new.user_id is distinct from old.user_id then
      raise exception 'Workspace membership identity cannot be changed.'
        using errcode = '42501';
    end if;
    if old.role = 'owner' or new.role = 'owner' then
      raise exception 'Workspace ownership cannot be changed through membership updates.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if old.role = 'owner' then
    raise exception 'The workspace owner cannot be removed through membership deletion.'
      using errcode = '42501';
  end if;
  return old;
end;
$$;

revoke all on function brandmind_private.protect_workspace_members() from public, anon, authenticated;
drop trigger if exists protect_workspace_members on public.workspace_members;
create trigger protect_workspace_members
  before insert or update or delete on public.workspace_members
  for each row execute function brandmind_private.protect_workspace_members();

drop policy if exists workspace_members_insert_owner_admin on public.workspace_members;
drop policy if exists workspace_members_update_owner_admin on public.workspace_members;
drop policy if exists workspace_members_delete_owner_admin on public.workspace_members;

-- Bootstrap: new workspace owner may insert only their own owner membership.
-- Owners can invite admins or members. Admins may add ordinary members only.
create policy workspace_members_insert_owner_admin
on public.workspace_members for insert to authenticated
with check (
  (brandmind_private.is_workspace_owner(workspace_id)
   and (role <> 'owner' or user_id = (select auth.uid())))
  or
  (brandmind_private.is_workspace_admin(workspace_id) and role = 'member')
);

-- Owners may manage non-owner roles; admins may manage members only.
-- An admin cannot promote themself, alter owner membership, or move identities.
create policy workspace_members_update_owner_admin
on public.workspace_members for update to authenticated
using (
  role <> 'owner' and
  (brandmind_private.is_workspace_owner(workspace_id) or
   (role = 'member' and brandmind_private.is_workspace_admin(workspace_id)))
)
with check (
  role <> 'owner' and
  (brandmind_private.is_workspace_owner(workspace_id) or
   (role = 'member' and brandmind_private.is_workspace_admin(workspace_id)))
);

create policy workspace_members_delete_owner_admin
on public.workspace_members for delete to authenticated
using (
  role <> 'owner' and
  (brandmind_private.is_workspace_owner(workspace_id) or
   (role = 'member' and brandmind_private.is_workspace_admin(workspace_id)))
);

comment on function brandmind_private.is_workspace_owner(uuid)
  is 'P0 authorization: explicit owner check, scoped to the requested workspace; not exposed through PostgREST.';
comment on function brandmind_private.is_workspace_admin(uuid)
  is 'P0 authorization: explicit admin check, scoped to the requested workspace; not exposed through PostgREST.';
