-- Provider acceptance and current post visibility are distinct facts.
-- Keep the existing published target, provider receipt, and attempts immutable.
create table if not exists public.publishing_visibility_checks (
  id uuid primary key default gen_random_uuid(),
  content_target_id uuid not null references public.content_targets(id) on delete cascade,
  brand_id uuid not null references public.brands(id),
  checked_by uuid not null references auth.users(id),
  state text not null check (state in ('public_visible','provider_found','not_found','unverified')),
  provider_permalink text,
  provider_identity text,
  message text not null,
  response_status integer,
  checked_at timestamptz not null default now()
);
create index if not exists publishing_visibility_target_time_idx
  on public.publishing_visibility_checks(content_target_id,checked_at desc);
create index if not exists publishing_visibility_brand_time_idx
  on public.publishing_visibility_checks(brand_id,checked_at desc);
alter table public.publishing_visibility_checks enable row level security;
revoke all on public.publishing_visibility_checks from public,anon,authenticated;
grant select,insert on public.publishing_visibility_checks to service_role;

comment on table public.publishing_visibility_checks is
  'Append-only manual and API visibility observations; never equate a provider create receipt with ongoing public visibility.';
