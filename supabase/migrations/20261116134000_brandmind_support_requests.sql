-- BrandMind authenticated customer support inbox (private, never exposed to anonymous API clients).
create table if not exists public.brandmind_support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_email text not null check (length(contact_email) between 3 and 254),
  category text not null check (category in ('account','publishing','scheduling','privacy','billing','other')),
  message text not null check (char_length(message) between 20 and 2400),
  status text not null default 'new' check (status in ('new','in_progress','resolved')),
  created_at timestamptz not null default now()
);
create index if not exists brandmind_support_requests_user_created_idx
  on public.brandmind_support_requests (user_id, created_at desc);
create index if not exists brandmind_support_requests_status_created_idx
  on public.brandmind_support_requests (status, created_at desc);
alter table public.brandmind_support_requests enable row level security;
revoke all on table public.brandmind_support_requests from anon, authenticated;
grant select, insert, update on table public.brandmind_support_requests to service_role;
comment on table public.brandmind_support_requests is
  'Private BrandMind support inbox. Read/write only through authorized server API and service role.';
