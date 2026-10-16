-- OAuth client registration/code storage and Bluesky state/session data are
-- server-managed only. Route handlers use createAdminClient().
-- Revoke the implicit client-facing grants, then keep only the required
-- server-side CRUD privileges for service_role.

revoke all privileges on table
  public.oauth_authorization_codes,
  public.oauth_clients,
  public.bluesky_oauth_states,
  public.bluesky_oauth_sessions
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.oauth_authorization_codes,
  public.oauth_clients,
  public.bluesky_oauth_states,
  public.bluesky_oauth_sessions
to service_role;

-- Privileged helper RPCs must not be callable through the exposed Data API.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.verify_brandmind_publishing_cron_token(text) from public, anon, authenticated;
grant execute on function public.verify_brandmind_publishing_cron_token(text) to service_role;
