-- Store posts that users published on their social platforms before joining BrandMind.
-- Archive entries never become publishing jobs.
create table if not exists public.social_post_archive (
 id uuid primary key default gen_random_uuid(),
 social_account_id uuid not null references public.social_accounts(id) on delete cascade,
 brand_id uuid not null references public.brands(id) on delete cascade,
 platform text not null,
 provider_post_id text not null,
 caption text not null default '',
 permalink text,
 media_url text,
 published_at timestamptz,
 metrics jsonb not null default '{}'::jsonb,
 synced_at timestamptz not null default now(),
 unique(social_account_id, provider_post_id)
);
create index if not exists social_post_archive_brand_published_idx on public.social_post_archive(brand_id,published_at desc);
create index if not exists social_post_archive_account_idx on public.social_post_archive(social_account_id);
alter table public.social_post_archive enable row level security;
revoke all on public.social_post_archive from public,anon,authenticated;
grant select,insert,update,delete on public.social_post_archive to service_role;
create policy social_post_archive_member_read on public.social_post_archive for select to authenticated using (
 exists (select 1 from public.brands b join public.workspace_members wm on wm.workspace_id=b.workspace_id
 where b.id=social_post_archive.brand_id and wm.user_id=(select auth.uid()))
);
grant select on public.social_post_archive to authenticated;