create table if not exists public.brand_identity (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null unique references public.brands(id) on delete cascade,
  logo_url text,
  primary_color text,
  secondary_color text,
  accent_color text,
  background_color text,
  text_color text,
  heading_font text,
  body_font text,
  visual_style text,
  imagery_rules text,
  logo_rules text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists brand_identity_brand_id_idx
  on public.brand_identity(brand_id);

alter table public.brand_identity enable row level security;

grant select, insert, update on public.brand_identity to authenticated;

create policy "brand_identity_select_member"
on public.brand_identity
for select
to authenticated
using (
  exists (
    select 1
    from public.brands b
    join public.workspace_members wm
      on wm.workspace_id = b.workspace_id
    where b.id = brand_identity.brand_id
      and wm.user_id = (select auth.uid())
  )
);

create policy "brand_identity_insert_member"
on public.brand_identity
for insert
to authenticated
with check (
  exists (
    select 1
    from public.brands b
    join public.workspace_members wm
      on wm.workspace_id = b.workspace_id
    where b.id = brand_identity.brand_id
      and wm.user_id = (select auth.uid())
  )
);

create policy "brand_identity_update_member"
on public.brand_identity
for update
to authenticated
using (
  exists (
    select 1
    from public.brands b
    join public.workspace_members wm
      on wm.workspace_id = b.workspace_id
    where b.id = brand_identity.brand_id
      and wm.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.brands b
    join public.workspace_members wm
      on wm.workspace_id = b.workspace_id
    where b.id = brand_identity.brand_id
      and wm.user_id = (select auth.uid())
  )
);

create or replace function public.set_brand_identity_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists brand_identity_updated_at on public.brand_identity;

create trigger brand_identity_updated_at
before update on public.brand_identity
for each row
execute function public.set_brand_identity_updated_at();
