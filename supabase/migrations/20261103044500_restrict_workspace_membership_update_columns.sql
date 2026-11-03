-- Restrict membership row updates to the role column only.
-- Workspace identity and creation timestamps are immutable to browser clients.
-- UPDATE role changes are still filtered by workspace-scoped RLS and triggers.
revoke update on table public.workspace_members from authenticated;
grant update (role) on public.workspace_members to authenticated;
