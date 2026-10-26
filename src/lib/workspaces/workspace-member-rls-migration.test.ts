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

  it("keeps fixed-search-path SECURITY DEFINER helpers outside the public API schema", () => {
    expect(migration).toMatch(/create schema if not exists private/i);
    expect(migration).toMatch(/revoke all on schema private from public, anon/i);
    expect(migration).toMatch(
      /create or replace function private\.is_workspace_owner\(target_workspace_id uuid\)[\s\S]*?security definer[\s\S]*?set search_path = ''/i,
    );
    expect(migration).toMatch(
      /create or replace function private\.is_workspace_admin\(target_workspace_id uuid\)[\s\S]*?security definer[\s\S]*?set search_path = ''/i,
    );
    expect(migration).toMatch(/revoke execute on function private\.is_workspace_admin\(uuid\)[\s\S]*?from public, anon/i);
    expect(migration).not.toMatch(/create or replace function public\.is_workspace_(owner|admin)/i);
  });

  it("restricts member insertion to workspace owners/admins and reserves the owner role", () => {
    const sql = policySql("workspace_members_insert_owner_admin");
    expect(sql).toMatch(/private\.is_workspace_admin\(workspace_id\)/i);
    expect(sql).toMatch(/role <> 'owner'/i);
    expect(sql).toMatch(/user_id = [\s\S]*?w\.owner_id/i);
    expect(sql).toMatch(/private\.is_workspace_owner\(workspace_id\)/i);
  });

  it("restricts client updates to role changes, not membership identity fields", () => {
    expect(migration).toMatch(/revoke update on table public\.workspace_members from authenticated/i);
    expect(migration).toMatch(/grant update \(role\) on table public\.workspace_members to authenticated/i);
  });

  it("prevents updates to the workspace owner's row and self-edits to membership roles", () => {
    const sql = policySql("workspace_members_update_owner_admin");
    expect(sql).toMatch(/using\s*\([\s\S]*?private\.is_workspace_admin\(workspace_id\)/i);
    expect(sql).toMatch(/user_id <> \(\s*select w\.owner_id/i);
    expect(sql).toMatch(/user_id <> \(select auth\.uid\(\)\)/i);
    expect(sql).toMatch(/with check\s*\([\s\S]*?private\.is_workspace_admin\(workspace_id\)/i);
    expect(sql).toMatch(/and role <> 'owner'/i);
  });

  it("prevents administrators from deleting the workspace owner's membership", () => {
    const sql = policySql("workspace_members_delete_owner_admin");
    expect(sql).toMatch(/private\.is_workspace_admin\(workspace_id\)/i);
    expect(sql).toMatch(/user_id <> \(\s*select w\.owner_id/i);
  });
});
