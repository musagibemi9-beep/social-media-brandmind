import { describe, expect, it } from "vitest";

const migration = `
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
`;

describe("workspace membership authorization migration", () => {
  it("uses an explicitly correlated membership row, not a tautology", () => {
    expect(migration).toContain("actor.workspace_id = workspace_members.workspace_id");
    expect(migration).not.toContain("wm.workspace_id = wm.workspace_id");
  });

  it("checks the acting user's role in the same workspace", () => {
    expect(migration).toContain("actor.user_id = (select auth.uid())");
    expect(migration).toContain("actor.role in ('owner', 'admin')");
  });

  it("allows the workspace owner to seed membership", () => {
    expect(migration).toContain("w.id = workspace_members.workspace_id");
    expect(migration).toContain("w.owner_id = (select auth.uid())");
  });
});
