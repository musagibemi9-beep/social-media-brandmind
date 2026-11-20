-- Enforce brand isolation at the database boundary for scheduled/published posts.
create or replace function public.brandmind_enforce_content_target_brand()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  content_brand uuid;
  account_brand uuid;
begin
  select brand_id into content_brand from public.content_items where id = new.content_id;
  select brand_id into account_brand from public.social_accounts where id = new.social_account_id;
  if content_brand is null or account_brand is null or content_brand <> account_brand then
    raise exception 'A post can only be assigned to a social account belonging to the same brand';
  end if;
  return new;
end;
$$;
revoke all on function public.brandmind_enforce_content_target_brand() from public,anon,authenticated;
drop trigger if exists brandmind_content_target_brand_guard on public.content_targets;
create trigger brandmind_content_target_brand_guard
before insert or update of content_id,social_account_id on public.content_targets
for each row execute function public.brandmind_enforce_content_target_brand();