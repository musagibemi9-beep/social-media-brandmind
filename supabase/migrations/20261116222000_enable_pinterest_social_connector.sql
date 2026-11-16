-- Add Pinterest without deleting or altering existing connected accounts.
alter table public.social_accounts drop constraint if exists social_accounts_platform_check;
alter table public.social_accounts add constraint social_accounts_platform_check
check (platform = any (array['facebook','instagram','linkedin','x','bluesky','tiktok','threads','youtube','pinterest']));
alter table public.social_oauth_states drop constraint if exists social_oauth_states_provider_check;
alter table public.social_oauth_states add constraint social_oauth_states_provider_check
check (provider = any (array['facebook','instagram','linkedin','x','threads','youtube','pinterest']));
