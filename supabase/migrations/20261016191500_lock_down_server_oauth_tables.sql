-- OAuth state, code, client registration and Bluesky session data are
-- server-managed only. Route handlers access them with createAdminClient().
-- RLS without table privileges is insufficiently explicit; remove Data API
-- table privileges from client-facing roles.

revoke all privileges on table
  public.oauth_authorization_codes,
  public.oauth_clients,
  public.bluesky_oauth_states,
  public.bluesky_oauth_sessions
from public, anon, authenticated;

grant all privileges on table
  public.oauth_authorization_codes,
  public.oauth_clients,
  public.bluesky_oauth_states,
  public.bluesky_oauth_sessions
to service_role;

-- Privileged helper functions are not RPC endpoints. The auth trigger
-- still executes handle_new_user() through PostgreSQL's trigger mechanism.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.verify_brandmind_publishing_cron_token(text) from public, anon, authenticated;
grant execute on function public.verify_brandmind_publishing_cron_token(text) to service_role;
