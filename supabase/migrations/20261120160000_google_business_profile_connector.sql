-- Google Business Profile is a separate authorized connector from YouTube.
alter table public.social_accounts drop constraint if exists social_accounts_platform_check;
alter table public.social_accounts add constraint social_accounts_platform_check
 check (platform = any(array['facebook','instagram','linkedin','x','bluesky','tiktok','threads','youtube','pinterest','google_business']));
alter table public.social_oauth_states drop constraint if exists social_oauth_states_provider_check;
alter table public.social_oauth_states add constraint social_oauth_states_provider_check
 check (provider = any(array['facebook','instagram','linkedin','x','threads','youtube','pinterest','google_business']));
alter table public.social_connection_candidates add column if not exists refresh_token_encrypted text;