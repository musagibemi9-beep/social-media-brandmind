-- Harden server-only OAuth storage and publishing scheduler authorization.
-- Keep service_role access for the server-side application; do not add client policies.

revoke all privileges on table
  public.bluesky_oauth_sessions,
  public.bluesky_oauth_states,
  public.oauth_authorization_codes,
  public.oauth_clients
from public, anon, authenticated;

revoke execute on function public.handle_new_user()
from public, anon, authenticated;

revoke execute on function public.is_workspace_member(uuid)
from public, anon;
grant execute on function public.is_workspace_member(uuid)
to authenticated, service_role;

revoke execute on function public.verify_brandmind_publishing_cron_token(text)
from public, anon, authenticated;
grant execute on function public.verify_brandmind_publishing_cron_token(text)
to service_role;

alter function public.handle_new_user() set search_path = '';
alter function public.is_workspace_member(uuid) set search_path = '';
alter function public.set_brand_identity_updated_at() set search_path = '';
alter function public.set_content_items_updated_at() set search_path = '';
