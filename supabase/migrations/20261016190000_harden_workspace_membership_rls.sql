-- BrandMind tenant authorization hardening.
-- Keep workspace membership checks private to PostgreSQL and prevent users
-- from editing their own role or moving membership rows between workspaces.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.is_workspace_member(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.workspace_members as wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
  );
$function$;

revoke all on function private.is_workspace_member(uuid) from public, anon, authenticated;
grant execute on function private.is_workspace_member(uuid) to authenticated;

-- The exposed public function previously used by application policies is no
-- longer a public API. Replace policies first, then revoke and remove it.
drop policy if exists workspaces_select_member on public.workspaces;
create policy workspaces_select_member
  on public.workspaces for select to authenticated
  using (private.is_workspace_member(id) or owner_id = (select auth.uid()));

drop policy if exists workspace_members_select_member on public.workspace_members;
create policy workspace_members_select_member
  on public.workspace_members for select to authenticated
  using (private.is_workspace_member(workspace_id));

drop policy if exists workspace_members_insert_owner_admin on public.workspace_members;
create policy workspace_members_insert_owner_admin
  on public.workspace_members for insert to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members as actor
      where actor.workspace_id = workspace_members.workspace_id
        and actor.user_id = (select auth.uid())
        and actor.role in ('owner', 'admin')
    )
    or exists (
      select 1
      from public.workspaces as w
      where w.id = workspace_members.workspace_id
        and w.owner_id = (select auth.uid())
    )
  );

drop policy if exists workspace_members_update_owner_admin on public.workspace_members;
create policy workspace_members_update_owner_admin
  on public.workspace_members for update to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as actor
      where actor.workspace_id = workspace_members.workspace_id
        and actor.user_id = (select auth.uid())
        and actor.role in ('owner', 'admin')
    )
  )
  with check (
    -- Updates cannot move a membership to another workspace, change the
    -- target user, or change anyone's role to/from owner. Admins may manage
    -- member records, but only an owner may grant/revoke admin or owner.
    private.is_workspace_member(workspace_members.workspace_id)
    and exists (
      select 1
      from public.workspace_members as actor
      where actor.workspace_id = workspace_members.workspace_id
        and actor.user_id = (select auth.uid())
        and (
          actor.role = 'owner'
          or (
            actor.role = 'admin'
            and workspace_members.role = 'member'
          )
        )
    )
    and (
      workspace_members.role = 'member'
      or exists (
        select 1
        from public.workspaces as w
        where w.id = workspace_members.workspace_id
          and w.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists workspace_members_delete_owner_admin on public.workspace_members;
create policy workspace_members_delete_owner_admin
  on public.workspace_members for delete to authenticated
  using (
    workspace_members.user_id <> (select auth.uid())
    and exists (
      select 1
      from public.workspace_members as actor
      where actor.workspace_id = workspace_members.workspace_id
        and actor.user_id = (select auth.uid())
        and actor.role in ('owner', 'admin')
    )
    and (
      workspace_members.role = 'member'
      or exists (
        select 1
        from public.workspaces as w
        where w.id = workspace_members.workspace_id
          and w.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists brands_select_member on public.brands;
create policy brands_select_member on public.brands
  for select to authenticated using (private.is_workspace_member(workspace_id));
drop policy if exists brands_insert_member on public.brands;
create policy brands_insert_member on public.brands
  for insert to authenticated
  with check (private.is_workspace_member(workspace_id) and created_by = (select auth.uid()));
drop policy if exists brands_update_member on public.brands;
create policy brands_update_member on public.brands
  for update to authenticated
  using (private.is_workspace_member(workspace_id))
  with check (private.is_workspace_member(workspace_id));
drop policy if exists brands_delete_member on public.brands;
create policy brands_delete_member on public.brands
  for delete to authenticated using (private.is_workspace_member(workspace_id));

drop policy if exists brand_knowledge_select_member on public.brand_knowledge;
create policy brand_knowledge_select_member on public.brand_knowledge
  for select to authenticated using (
    exists (select 1 from public.brands b
      where b.id = brand_knowledge.brand_id
        and private.is_workspace_member(b.workspace_id))
  );
drop policy if exists brand_knowledge_insert_member on public.brand_knowledge;
create policy brand_knowledge_insert_member on public.brand_knowledge
  for insert to authenticated with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.brands b
      where b.id = brand_knowledge.brand_id
        and private.is_workspace_member(b.workspace_id))
  );
drop policy if exists brand_knowledge_update_member on public.brand_knowledge;
create policy brand_knowledge_update_member on public.brand_knowledge
  for update to authenticated using (
    exists (select 1 from public.brands b
      where b.id = brand_knowledge.brand_id
        and private.is_workspace_member(b.workspace_id))
  ) with check (
    exists (select 1 from public.brands b
      where b.id = brand_knowledge.brand_id
        and private.is_workspace_member(b.workspace_id))
  );
drop policy if exists brand_knowledge_delete_member on public.brand_knowledge;
create policy brand_knowledge_delete_member on public.brand_knowledge
  for delete to authenticated using (
    exists (select 1 from public.brands b
      where b.id = brand_knowledge.brand_id
        and private.is_workspace_member(b.workspace_id))
  );

drop policy if exists brand_assets_select_member on public.brand_assets;
create policy brand_assets_select_member on public.brand_assets
  for select to authenticated using (
    exists (select 1 from public.brands b
      where b.id = brand_assets.brand_id
        and private.is_workspace_member(b.workspace_id))
  );
drop policy if exists brand_assets_insert_member on public.brand_assets;
create policy brand_assets_insert_member on public.brand_assets
  for insert to authenticated with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.brands b
      where b.id = brand_assets.brand_id
        and private.is_workspace_member(b.workspace_id))
  );
drop policy if exists brand_assets_update_member on public.brand_assets;
create policy brand_assets_update_member on public.brand_assets
  for update to authenticated using (
    exists (select 1 from public.brands b
      where b.id = brand_assets.brand_id
        and private.is_workspace_member(b.workspace_id))
  ) with check (
    exists (select 1 from public.brands b
      where b.id = brand_assets.brand_id
        and private.is_workspace_member(b.workspace_id))
  );
drop policy if exists brand_assets_delete_member on public.brand_assets;
create policy brand_assets_delete_member on public.brand_assets
  for delete to authenticated using (
    exists (select 1 from public.brands b
      where b.id = brand_assets.brand_id
        and private.is_workspace_member(b.workspace_id))
  );

-- Move the helper out of the exposed schema, removing default PUBLIC EXECUTE.
revoke all on function public.is_workspace_member(uuid) from public, anon, authenticated;
drop function public.is_workspace_member(uuid);

-- This trigger function is called by a trusted auth.users trigger only.
revoke all on function public.handle_new_user() from public, anon, authenticated;
