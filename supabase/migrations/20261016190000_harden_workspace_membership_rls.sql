-- BrandMind tenant authorization hardening.
-- Keep membership helpers out of the exposed schema and avoid recursive RLS
-- by looking up the authenticated actor's role through a narrow private RPC.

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

create or replace function private.workspace_actor_role(target_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select wm.role
  from public.workspace_members as wm
  where wm.workspace_id = target_workspace_id
    and wm.user_id = (select auth.uid())
  limit 1;
$function$;

revoke all on function private.is_workspace_member(uuid) from public, anon, authenticated;
revoke all on function private.workspace_actor_role(uuid) from public, anon, authenticated;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.workspace_actor_role(uuid) to authenticated;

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
    private.workspace_actor_role(workspace_members.workspace_id) in ('owner', 'admin')
    or exists (
      select 1
      from public.workspaces as w
      where w.id = workspace_members.workspace_id
        and w.owner_id = (select auth.uid())
    )
  );

-- Direct membership updates are intentionally disabled for authenticated
-- clients. A future invitation/role-management service must enforce immutable
-- workspace/user identifiers and owner-only role elevation in one transaction.
drop policy if exists workspace_members_update_owner_admin on public.workspace_members;
revoke update on public.workspace_members from anon, authenticated;

drop policy if exists workspace_members_delete_owner_admin on public.workspace_members;
create policy workspace_members_delete_owner_admin
  on public.workspace_members for delete to authenticated
  using (
    workspace_members.user_id <> (select auth.uid())
    and private.workspace_actor_role(workspace_members.workspace_id) in ('owner', 'admin')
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

-- A separate owner guard ensures workspace ownership cannot be orphaned even
-- if the owner is removed from workspace_members by a privileged server path.
create or replace function private.prevent_workspace_owner_membership_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if exists (
    select 1 from public.workspaces as w
    where w.id = old.workspace_id
      and w.owner_id = old.user_id
  ) then
    raise exception 'Workspace owner membership cannot be deleted'
      using errcode = '42501';
  end if;
  return old;
end;
$function$;

revoke all on function private.prevent_workspace_owner_membership_delete() from public, anon, authenticated;

drop trigger if exists workspace_owner_membership_delete_guard on public.workspace_members;
create trigger workspace_owner_membership_delete_guard
  before delete on public.workspace_members
  for each row execute function private.prevent_workspace_owner_membership_delete();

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

-- Remove the legacy exposed membership RPC and limit auth-trigger execution
-- to the trusted trigger context.
revoke all on function public.is_workspace_member(uuid) from public, anon, authenticated;
drop function public.is_workspace_member(uuid);
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- The publisher's internal server route verifies the stored Vault token via
-- the service client; this RPC is not an exposed Data API endpoint.
revoke all on function public.verify_brandmind_publishing_cron_token(text) from public, anon, authenticated;
grant execute on function public.verify_brandmind_publishing_cron_token(text) to service_role;
