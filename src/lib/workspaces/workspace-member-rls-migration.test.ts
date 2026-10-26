import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../../supabase/migrations/20261026150000_fix_workspace_member_authorization.sql",
    import.meta.url,
  ),
  "utf8",
);

function policySql(name: string) {
  const match = migration.match(
    new RegExp(`create policy ${name}[\\s\\S]*?;`, "i"),
  );
  return match?.[0] ?? "";
}

describe("workspace-member RLS migration", () => {
  it("removes the tautological workspace comparison", () => {
    expect(migration).not.toMatch(/wm\.workspace_id\s*=\s*wm\.workspace_id/i);
  });

  it("uses fixed-search-path SECURITY DEFINER helpers for membership administration", () => {
    expect(migration).toMatch(
      /create or replace function public\.is_workspace_owner\(target_workspace_id uuid\)[\s\S]*?security definer[\s\S]*?set search_path = ''/i,
    );
    expect(migration).toMatch(
      /create or replace function public\.is_workspace_admin\(target_workspace_id uuid\)[\s\S]*?security definer[\s\S]*?set search_path = ''/i,
    );
    expect(migration).toMatch(/revoke execute on function public\.is_workspace_admin\(uuid\)[\s\S]*?from public, anon/i);
  });

  it("restricts member insertion to workspace owners/admins and reserves the owner role", () => {
    const sql = policySql("workspace_members_insert_owner_admin");
    expect(sql).toMatch(/public\.is_workspace_admin\(workspace_id\)/i);
    expect(sql).toMatch(/role <> 'owner'/i);
    expect(sql).toMatch(/user_id = [\s\S]*?w\.owner_id/i);
    expect(sql).toMatch(/public\.is_workspace_owner\(workspace_id\)/i);
  });

  it("prevents updates to the workspace owner's row and self-edits to membership roles", () => {
    const sql = policySql("workspace_members_update_owner_admin");
    expect(sql).toMatch(/using\s*\([\s\S]*?public\.is_workspace_admin\(workspace_id\)/i);
    expect(sql).toMatch(/user_id <> \(\s*select w\.owner_id/i);
    expect(sql).toMatch(/user_id <> \(select auth\.uid\(\)\)/i);
    expect(sql).toMatch(/with check\s*\([\s\S]*?public\.is_workspace_admin\(workspace_id\)/i);
  });

  it("prevents administrators from deleting the workspace owner's membership", () => {
    const sql = policySql("workspace_members_delete_owner_admin");
    expect(sql).toMatch(/public\.is_workspace_admin\(workspace_id\)/i);
    expect(sql).toMatch(/user_id <> \(\s*select w\.owner_id/i);
  });
});
