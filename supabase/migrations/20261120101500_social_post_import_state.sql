-- Tracks page-by-page imports without persisting provider token-bearing URLs.
create table if not exists public.social_post_import_state (
 social_account_id uuid primary key references public.social_accounts(id) on delete cascade,
 brand_id uuid not null references public.brands(id) on delete cascade,
 next_cursor text,
 history_complete boolean not null default false,
 last_imported_at timestamptz,
 imported_count integer not null default 0 check(imported_count >= 0),
 last_error text,
 updated_at timestamptz not null default now()
);
create index if not exists social_post_import_state_brand_idx on public.social_post_import_state(brand_id);
alter table public.social_post_import_state enable row level security;
revoke all on public.social_post_import_state from public, anon, authenticated;
grant select,insert,update,delete on public.social_post_import_state to service_role;