-- OAuth client registration/code storage and Bluesky state/session data are
-- server-managed only. Route handlers already use createAdminClient().
-- RLS without explicit table privileges would leave the browser API surface
-- unnecessarily permissive.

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

-- The authorization-code and client data are accessed only with service_role
-- in the server-side OAuth routes. The Vault verifier is likewise server-only.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.verify_brandmind_publishing_cron_token(text) from public, anon, authenticated;
grant execute on function public.verify_brandmind_publishing_cron_token(text) to service_role;
