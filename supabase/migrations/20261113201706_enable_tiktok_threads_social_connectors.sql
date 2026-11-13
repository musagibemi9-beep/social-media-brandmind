-- Applied to live BrandMind Supabase as migration 20261113201706.
-- Preserve all existing account records while allowing TikTok and Threads connectors.
ALTER TABLE public.social_accounts DROP CONSTRAINT IF EXISTS social_accounts_platform_check;
ALTER TABLE public.social_accounts ADD CONSTRAINT social_accounts_platform_check
  CHECK (platform = ANY (ARRAY['facebook','instagram','linkedin','x','bluesky','tiktok','threads']));
ALTER TABLE public.social_oauth_states DROP CONSTRAINT IF EXISTS social_oauth_states_provider_check;
ALTER TABLE public.social_oauth_states ADD CONSTRAINT social_oauth_states_provider_check
  CHECK (provider = ANY (ARRAY['facebook','instagram','linkedin','x','threads']));
