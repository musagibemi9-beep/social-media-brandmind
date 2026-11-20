-- Allow requests for WhatsApp Business without implying that its API connector is operational.
-- Existing request entries and permissions remain unchanged.
alter table public.brandmind_integration_requests
  drop constraint if exists brandmind_integration_requests_platform_check;
alter table public.brandmind_integration_requests
  add constraint brandmind_integration_requests_platform_check
  check (platform = any (array['pinterest','threads','youtube','reddit','snapchat','mastodon','telegram','google_business','whatsapp_business']));
