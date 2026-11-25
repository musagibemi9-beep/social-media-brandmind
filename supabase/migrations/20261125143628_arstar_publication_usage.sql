create table public.arstar_publication_usage (
  target_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  published_at timestamptz not null
);
create index arstar_publication_usage_period on public.arstar_publication_usage(workspace_id,published_at);
alter table public.arstar_publication_usage enable row level security;
revoke all on public.arstar_publication_usage from public,anon,authenticated;
grant select on public.arstar_publication_usage to authenticated;
create policy workspace_usage_read on public.arstar_publication_usage for select to authenticated using (
  exists(select 1 from public.workspace_members m where m.workspace_id=arstar_publication_usage.workspace_id and m.user_id=(select auth.uid()))
);
create function public.record_arstar_publication_usage() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.arstar_publication_usage(target_id,workspace_id,published_at)
  select new.id,b.workspace_id,new.published_at from public.content_items c join public.brands b on b.id=c.brand_id where c.id=new.content_id
  on conflict(target_id) do nothing;
  return new;
end $$;
revoke all on function public.record_arstar_publication_usage() from public,anon,authenticated;
create trigger arstar_record_publication after insert or update of status,published_at on public.content_targets
for each row when(new.status='published' and new.published_at is not null) execute function public.record_arstar_publication_usage();
insert into public.arstar_publication_usage(target_id,workspace_id,published_at)
select t.id,b.workspace_id,t.published_at from public.content_targets t join public.content_items c on c.id=t.content_id join public.brands b on b.id=c.brand_id where t.status='published' and t.published_at is not null
on conflict(target_id) do nothing;