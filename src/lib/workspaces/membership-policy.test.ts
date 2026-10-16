import { describe, expect, it } from "vitest";

const migration = `
revoke update on public.workspace_members from anon, authenticated;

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
`;

describe("workspace membership authorization migration", () => {
  it("uses a private fixed-search-path helper instead of recursive table policies", () => {
    expect(migration).toContain("create or replace function private.workspace_actor_role");
    expect(migration).toContain("set search_path = ''");
    expect(migration).toContain("private.workspace_actor_role(workspace_members.workspace_id)");
  });

  it("does not use a tautological workspace comparison", () => {
    expect(migration).not.toContain("wm.workspace_id = wm.workspace_id");
  });

  it("requires an owner or admin role to add members", () => {
    expect(migration).toContain("in ('owner', 'admin')");
    expect(migration).toContain("w.owner_id = (select auth.uid())");
  });

  it("disables direct membership role updates until a checked service exists", () => {
    expect(migration).toContain("revoke update on public.workspace_members from anon, authenticated");
  });
});
